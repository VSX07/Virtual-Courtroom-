// VirtualCourtroom.js
import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Button,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import uuid from "react-native-uuid";
import { io } from 'socket.io-client';
import { API_BASE } from '../config/api';

// =====================================================
// 🔥 GROQ — AI Judge (Verdict Generator)
// =====================================================
async function getVerdictFromGroq(caseDescription, lawyer1, lawyer2) {
  const API_KEY = "YOUR_GROQ_API_KEY_HERE"; // << replace with your key

  const prompt = `
You are an unbiased judge in a virtual courtroom.

Case Description:
${caseDescription}

Lawyer 1 Arguments:
${lawyer1}

Lawyer 2 Arguments:
${lawyer2}

Return STRICT JSON ONLY:
{
  "winner": "Lawyer 1" | "Lawyer 2",
  "reason": "2-4 sentences explaining the decision."
}
`;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${API_KEY}`
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.4
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq API Error ${res.status}: ${errText}`);
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || "{}";

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = JSON.parse(
        raw
          .replace(/^\s*json\s*/i, "")
          .replace(/(\bwinner\b|\breason\b)\s*:/g, '"$1":')
      );
    }

    return {
      winner: parsed.winner || "Undecided",
      reason: parsed.reason || "No explanation provided."
    };
  } catch (e) {
    console.error("Groq Verdict Error:", e);
    return {
      winner: "Error",
      reason: "AI was unable to generate a verdict."
    };
  }
}

// =====================================================
// 🏛️ Virtual Courtroom Component
// =====================================================
export default function VirtualCourtroom({ route }) {
  const { caseType } = route.params;
  const headerHeight = useHeaderHeight();
  const scrollRef = useRef(null);
  const socketRef = useRef(null);

  const scrollToEnd = () =>
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);

  useEffect(() => {
    // 1. Setup real-time WebSockets
    socketRef.current = io(API_BASE);
    
    // 2. Join specific courtroom
    socketRef.current.emit('joins-courtroom', caseType);

    // 3. Listen for broadcast events from others
    socketRef.current.on('broadcast-argument', (data) => {
      console.log('Real-time websocket broadcast received:', data);
    });

    const showListener = Keyboard.addListener("keyboardDidShow", scrollToEnd);
    
    return () => {
      showListener.remove();
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [caseType]);

  const [messages, setMessages] = useState([
    {
      id: "intro",
      role: "judge",
      text: `Welcome to Virtual Courtroom — ${caseType}. Please describe the case to begin.`
    }
  ]);

  const [step, setStep] = useState(0); // 0=case, 1=l1, 2=l2, 3=verdict
  const [round, setRound] = useState(1);
  const MAX_ROUNDS = 3;

  const [caseDescription, setCaseDescription] = useState("");
  const [l1Rounds, setL1Rounds] = useState([]);
  const [l2Rounds, setL2Rounds] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const placeholder = () => {
    if (step === 0) return "Enter case description…";
    if (step === 1) return `Round ${round} — Lawyer 1, your argument…`;
    if (step === 2) return `Round ${round} — Lawyer 2, your rebuttal…`;
    return "Verdict delivered.";
  };

  const addJudgeMessage = (text) => {
    setMessages((prev) => [...prev, { id: Date.now() + "-judge", role: "judge", text }]);
    scrollToEnd();
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    // Broadcast message to room in real-time
    if (socketRef.current) {
      socketRef.current.emit('send-argument', { roomId: caseType, argument: text });
    }

    // STEP 0 — Case description
    if (step === 0) {
      setCaseDescription(text);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + "-case", role: "system", text: `📄 Case Description:\n${text}` }
      ]);
      setInput("");
      setStep(1);
      addJudgeMessage("Round 1 — Lawyer 1, present your first argument.");
      return;
    }

    // STEP 1 — Lawyer 1 argument
    if (step === 1) {
      setL1Rounds((prev) => [...prev, text]);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + `-l1-r${round}`, role: "lawyer1", text }
      ]);
      setInput("");
      setStep(2);
      addJudgeMessage(`Round ${round} — Lawyer 2, present your rebuttal.`);
      return;
    }

    // STEP 2 — Lawyer 2 rebuttal
    if (step === 2) {
      setL2Rounds((prev) => [...prev, text]);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + `-l2-r${round}`, role: "lawyer2", text }
      ]);
      setInput("");

      // More rounds remaining
      if (round < MAX_ROUNDS) {
        const next = round + 1;
        setRound(next);
        setStep(1);
        addJudgeMessage(`Round ${next} — Lawyer 1, continue your argument.`);
        return;
      }

      // All rounds done → Verdict
      setLoading(true);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + "-thinking", role: "judge", text: "Judge is thinking…" }
      ]);
      scrollToEnd();

      const lawyer1Combined = l1Rounds.map((t, i) => `Round ${i + 1}: ${t}`).join("\n");
      const lawyer2Combined = [...l2Rounds, text]
        .map((t, i) => `Round ${i + 1}: ${t}`)
        .join("\n");

      const verdict = await getVerdictFromGroq(
        caseDescription,
        lawyer1Combined,
        lawyer2Combined
      );

      setMessages((prev) => [
        ...prev.filter((m) => !m.id.includes("-thinking")),
        {
          id: Date.now() + "-verdict",
          role: "judge",
          text: `🏆 Verdict\nWinner: ${verdict.winner}\nReason: ${verdict.reason}`
        }
      ]);

      setLoading(false);
      setStep(3); // verdict delivered
      scrollToEnd();
    }
  };

  const disabled = loading || step === 3;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={headerHeight}
    >
      <SafeAreaView style={styles.container}>
        <Text style={styles.header}>Virtual Courtroom — {caseType}</Text>

        <KeyboardAwareScrollView
          ref={scrollRef}
          contentContainerStyle={styles.chat}
          enableAutomaticScroll
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={scrollToEnd}
        >
          {messages.map((m) => (
            <ChatBubble key={m.id} {...m} />
          ))}

          {loading && <ActivityIndicator size="small" color="#444" style={{ marginTop: 10 }} />}

          <View style={{ height: 60 }} />
        </KeyboardAwareScrollView>

        <View style={styles.inputBar}>
          <TextInput
            style={styles.textInput}
            multiline
            value={input}
            onChangeText={setInput}
            placeholder={placeholder()}
            editable={!disabled}
          />
          <Button title="Send" onPress={sendMessage} disabled={!input.trim() || disabled} />
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

// =====================================================
// 💬 Chat Bubble Component
// =====================================================
function ChatBubble({ role, text }) {
  const isJudge = role === "judge";
  const isL1 = role === "lawyer1";
  const isL2 = role === "lawyer2";

  const bubbleStyle = [
    styles.bubble,
    isJudge
      ? styles.judgeBubble
      : isL1
      ? styles.lawyer1Bubble
      : isL2
      ? styles.lawyer2Bubble
      : styles.systemBubble
  ];

  const name =
    isJudge
      ? "👨‍⚖️ Judge"
      : isL1
      ? "🧑‍💼 Lawyer 1"
      : isL2
      ? "🧑‍💼 Lawyer 2"
      : "📄 Case";

  return (
    <View style={styles.row}>
      <View style={bubbleStyle}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.msg}>{text}</Text>
      </View>
    </View>
  );
}

// =====================================================
// 🎨 Styles
// =====================================================
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FB" },
  header: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#DDD"
  },
  chat: { padding: 12 },
  row: { marginVertical: 6 },
  bubble: {
    padding: 10,
    borderRadius: 14,
    maxWidth: "85%"
  },
  judgeBubble: { backgroundColor: "#FFF" },
  lawyer1Bubble: { backgroundColor: "#D9FCE3" },
  lawyer2Bubble: { backgroundColor: "#E0E8FF" },
  systemBubble: { backgroundColor: "#FFEFCB" },
  name: { fontSize: 12, fontWeight: "700", marginBottom: 4 },
  msg: { fontSize: 15, lineHeight: 22 },
  inputBar: {
    flexDirection: "row",
    padding: 12,
    borderTopWidth: 1,
    borderColor: "#DDD",
    backgroundColor: "#FFF"
  },
  textInput: {
    flex: 1,
    minHeight: 45,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: "#CCC",
    borderRadius: 10,
    padding: 10,
    backgroundColor: "#FAFAFA"
  }
});


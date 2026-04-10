// src/screens/
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE } from "../config/api";

// ⚠️ Using env variable from .env (Expo standard)
const OPENAI_KEY = process.env.EXPO_PUBLIC_OPENAI_API_KEY;

let globalMsgId = 0;
const nextMsgId = () => ++globalMsgId;

// ---------------- OpenAI helpers (opponent & judge) ----------------

async function generateOpponentFromOpenAI({
  caseDescription,
  judgeProfileText,
  opponentProfileText,
  roundNumber,
  prevUserRounds = [],
  prevOpponentRounds = [],
  userCurrentArg,
}) {
  const prompt = `
You are an experienced defense/counsel (Lawyer 2) who must rebut the user's argument in Round ${roundNumber}.

Judge profile (historical patterns):
${judgeProfileText || "No judge profile available."}

Opponent (Lawyer) historical profile:
${opponentProfileText || "No opponent profile available."}

Case summary:
${caseDescription}

Previous user (Lawyer 1) arguments:
${
  prevUserRounds.length
    ? prevUserRounds
        .map((t, i) => `Round ${i + 1}: ${t}`)
        .join("\n")
    : "None"
}

Previous opponent (Lawyer 2) arguments:
${
  prevOpponentRounds.length
    ? prevOpponentRounds
        .map((t, i) => `Round ${i + 1}: ${t}`)
        .join("\n")
    : "None"
}

User's current argument (to respond to):
${userCurrentArg}

Instructions:
- Produce a concise, persuasive rebuttal tailored to the opponent style and the judge's tendencies.
- Use 3-6 sentences. Focus on legal points, evidence, logic, and where possible exploit typical judge preferences listed above.
- Do NOT produce JSON, only the argument text.
`;

  try {
    const res = await fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENAI_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7,
        }),
      }
    );

    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`OpenAI opponent HTTP ${res.status}: ${txt}`);
    }

    const data = await res.json();
    return (
      data?.choices?.[0]?.message?.content?.trim() ||
      "No rebuttal generated."
    );
  } catch (e) {
    console.error("generateOpponentFromOpenAI error:", e);
    return "Opponent could not generate rebuttal due to AI error.";
  }
}

async function judgeEvaluateFromOpenAI({
  caseDescription,
  judgeProfileText,
  userArgCombined,
  opponentArgCombined,
  roundNumber,
  final = false,
}) {
  const prompt = final
    ? `
You are the AI Judge (final verdict) using this judge's historical profile to assess the arguments.

Judge profile:
${judgeProfileText || "No judge profile available."}

Case:
${caseDescription}

Combined User (Lawyer 1) arguments (all rounds):
${userArgCombined}

Combined Opponent (Lawyer 2) arguments (all rounds):
${opponentArgCombined}

Instruction:
Return ONLY strict JSON:
{
  "winner": "Lawyer 1" | "Lawyer 2" | "Undecided",
  "reason": "A concise 2-4 sentence justification rooted in evidence and judge's tendencies."
}
No extra text.
`
    : `
You are the AI Judge giving brief feedback for Round ${roundNumber} using this judge's historical profile.

Judge profile:
${judgeProfileText || "No judge profile available."}

Case:
${caseDescription}

User (Lawyer 1) argument (this round):
${userArgCombined ? userArgCombined.split("\n").slice(-1)[0] : "N/A"}

Opponent (Lawyer 2) argument (this round):
${
  opponentArgCombined
    ? opponentArgCombined.split("\n").slice(-1)[0]
    : "N/A"
}

Instruction:
Return ONLY strict JSON:
{
  "feedback": "One-sentence focused feedback about which argument is stronger this round and why.",
  "preferred": "Lawyer 1" | "Lawyer 2" | "Neither"
}
No extra text.
`;

  try {
    const res = await fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENAI_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: final ? 0.25 : 0.25,
        }),
      }
    );

    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`OpenAI judge HTTP ${res.status}: ${txt}`);
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content ?? "{}";

    try {
      return JSON.parse(raw);
    } catch {
      const cleaned = raw
        .replace(/^(?:\s*json\s*)/i, "")
        .replace(
          /(\bfeedback\b|\bpreferred\b|\bwinner\b|\breason\b)\s*:/g,
          '"$1":'
        );
      return JSON.parse(cleaned);
    }
  } catch (e) {
    console.error("judgeEvaluateFromOpenAI error:", e);
    return final
      ? { winner: "Error", reason: "Could not fetch judge verdict." }
      : { feedback: "Judge evaluation failed.", preferred: "Neither" };
  }
}

// ---------------- Component ----------------

export default function AICourtroomChat({ route, navigation }) {
  const { selectedJudge, selectedOpponent, caseDescription, caseType } =
    route.params || {};
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();

  const [historyProfile, setHistoryProfile] = useState(null);
  const [messages, setMessages] = useState([]);
  const [round, setRound] = useState(1);
  const MAX_ROUNDS = 3;
  const [running, setRunning] = useState(false);
  const [userInput, setUserInput] = useState("");
  const [debateId, setDebateId] = useState(null);
  const [hearingLoading, setHearingLoading] = useState(true);
  const [generatingArg, setGeneratingArg] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const scrollRef = useRef(null);

  useEffect(() => {
    if (!selectedJudge || !selectedOpponent || !caseDescription) {
      Alert.alert(
        "Missing data",
        "Missing judge/opponent/case info. Go back and select again."
      );
      navigation.goBack();
      return;
    }

    (async () => {
      await fetchHistory(selectedJudge.id, selectedOpponent.id);
      await startSimulation();
    })();
  }, []);

  const scrollToEnd = () => {
    setTimeout(
      () =>
        scrollRef.current?.scrollToEnd?.({
          animated: true,
        }),
      120
    );
  };

  async function fetchHistory(judgeId, opponentId) {
    try {
      const res = await fetch(
        `${API_BASE}/api/court/history?judge_id=${judgeId}&opponent_id=${opponentId}`
      );
      const data = await res.json();

      const judgeSummary = data?.judge_stats
        ? [
            `Strictness: ${data.judge_stats.strictness || "unknown"}`,
            `Favours evidence: ${
              data.judge_stats.favours_evidence || 0
            }%`,
            `Favours emotion: ${
              data.judge_stats.favours_emotion || 0
            }%`,
          ].join("\n")
        : "No judge stats";

      const opponentSummary = data?.opponent_stats
        ? [
            `Tone: ${data.opponent_stats.tone || "unknown"}`,
            `Style: ${data.opponent_stats.style || "unknown"}`,
          ].join("\n")
        : "No opponent stats";

      setHistoryProfile({
        judgeText: judgeSummary,
        opponentText: opponentSummary,
        sampleRounds: data?.sample_rounds || [],
      });
      pushMessage(
        "system",
        `Loaded history profile for judge and opponent.`
      );
    } catch (e) {
      console.error("fetchHistory error:", e);
      Alert.alert("Error", "Could not load history profile.");
    }
  }

  const pushMessage = (role, text) => {
    const id = nextMsgId();
    setMessages((m) => [...m, { id, role, text }]);
    scrollToEnd();
  };

  async function createDebateRow() {
    try {
      const res = await fetch(`${API_BASE}/api/court/debates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: 1,
          judge_id: selectedJudge.id,
          opponent_id: selectedOpponent.id,
          case_type: caseType,
          user_case_summary: caseDescription,
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        console.log(`createDebateRow HTTP ${res.status}: ${txt} (Fallback activated)`);
        // Return a mock ID so the frontend simulation can still run without a DB
        return { id: 99999 + Math.floor(Math.random() * 1000) };
      }

      const json = await res.json();
      console.log("createDebateRow response", json);
      return json;
    } catch (e) {
      console.error("createDebateRow network error:", e);
      return { id: 99999 + Math.floor(Math.random() * 1000) };
    }
  }

  async function saveRound(
    debateIdParam,
    roundNumber,
    userArg,
    opponentArg,
    judgeFeedback
  ) {
    try {
      await fetch(
        `${API_BASE}/api/court/debates/${debateIdParam}/rounds`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            round_number: roundNumber,
            user_argument: userArg,
            opponent_argument: opponentArg,
            judge_feedback: judgeFeedback,
          }),
        }
      );
    } catch (e) {
      console.error("saveRound error:", e);
    }
  }

  const startSimulation = async () => {
    setMessages([]);
    setRound(1);
    setHearingLoading(true);

    let debateRow;
    try {
      debateRow = await createDebateRow();
      if (!debateRow?.id) {
        throw new Error("debate id missing");
      }
      setDebateId(debateRow.id);
      setRunning(true);
    } catch (e) {
      console.error("startSimulation debate creation error", e);
      Alert.alert(
        "Error",
        "Failed to create debate row. Simulation cannot continue."
      );
      setRunning(false);
      return { success: false };
    }

    // FIRST show realistic RAG hearing
    try {
      const prompt = `You are a virtual AI Judge named ${selectedJudge.name}.
Start the courtroom simulation for the following case:
Case Facts: ${caseDescription}
Opposing Counsel: ${selectedOpponent.name}

Write a short introductory statement (2-3 sentences) opening the court, stating the case, and asking Lawyer 1 (User) to present their opening argument.`;

      const hearingRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENAI_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7,
        }),
      });

      if (!hearingRes.ok) {
        throw new Error("OpenAI hearing failed");
      }

      const hearingData = await hearingRes.json();
      const hearingText = hearingData?.choices?.[0]?.message?.content?.trim() || `Simulation starting with Judge: ${selectedJudge.name}`;
      pushMessage("judge", hearingText);
    } catch (e) {
      console.error("Hearing error in startSimulation:", e);
      pushMessage("judge", `Simulation starting with Judge: ${selectedJudge.name}`);
      pushMessage("system", `Case: ${caseDescription}`);
    } finally {
      setHearingLoading(false);
    }

    // THEN continue to debate mode
    pushMessage(
      "judge",
      `Round 1 — Please present your argument as Lawyer (You).`
    );

    return { success: true, debateId: debateRow.id };
  };

  // ----------------- Speech to Text -----------------

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Permission required', 'Microphone access is needed for speech-to-text.');
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);
    } catch (err) {
      console.error('Failed to start recording', err);
      Alert.alert('Error', 'Could not start recording.');
    }
  };

  const stopRecording = async () => {
    if (!isRecording) return;

    try {
      setIsRecording(false);
      await recorder.stop();
      const uri = recorder.uri;

      if (uri) {
        await transcribeAudio(uri);
      }
    } catch (err) {
      console.error('Failed to stop recording', err);
      Alert.alert('Error', 'Could not stop recording.');
    }
  };

  const transcribeAudio = async (audioUri) => {
    try {
      setTranscribing(true);

      const formData = new FormData();
      formData.append('file', {
        uri: audioUri,
        type: 'audio/m4a',
        name: 'recording.m4a',
      });
      formData.append('model', 'whisper-1');

      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${OPENAI_KEY}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const txt = await response.text();
        throw new Error(`Whisper HTTP ${response.status}: ${txt}`);
      }

      const data = await response.json();
      const transcription = data.text || '';
      setUserInput(prev => prev ? `${prev} ${transcription}` : transcription);
      pushMessage('system', 'Speech transcribed successfully.');
    } catch (error) {
      console.error('Transcription error:', error);
      Alert.alert('Error', 'Failed to transcribe audio. Please try again.');
    } finally {
      setTranscribing(false);
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  // ----------------- AI Argument Generation -----------------

  const generateArgument = async () => {
    if (!selectedJudge || !selectedOpponent || !caseDescription) {
      Alert.alert("Missing data", "Cannot generate argument without judge/opponent/case info.");
      return;
    }

    try {
      setGeneratingArg(true);
      
      const prompt = `You are a lawyer (Lawyer 1) preparing an argument for a virtual courtroom.
Judge: ${selectedJudge?.name}
Opposing Counsel: ${selectedOpponent?.name}
Case Facts: ${caseDescription}

Please generate a compelling, professional, and logical legal argument (2-4 sentences) that I can use in my opening statement or rebuttal against the opposing counsel. Do not use placeholders, and provide only the argument text directly.`;

      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENAI_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7,
        }),
      });

      if (!response.ok) {
        const txt = await response.text();
        throw new Error(`OpenAI argument generation HTTP ${response.status}: ${txt}`);
      }

      const data = await response.json();
      const argument = data?.choices?.[0]?.message?.content?.trim() || "No argument generated.";
      setUserInput(argument);
      pushMessage("system", "AI-generated argument loaded. Review and submit.");
    } catch (error) {
      console.error('Error generating argument:', error);
      Alert.alert("Error", "Failed to generate argument. Please try again.");
    } finally {
      setGeneratingArg(false);
    }
  };

  // ----------------- User argument flow -----------------

  const submitUserArgument = async () => {
    // If the simulation is not running (e.g., after refresh or debate creation failure), try to restart seamlessly.
    let activeDebateId = debateId;
    if (!running || !activeDebateId) {
      const res = await startSimulation();
      if (!res?.success || !res?.debateId) {
        Alert.alert("Not running", "Could not start the simulation. Please try again.");
        return;
      }
      activeDebateId = res.debateId;
    }

    const userArg = userInput.trim();
    if (!userArg) {
      Alert.alert(
        "Empty argument",
        "Please type your argument before submitting."
      );
      return;
    }

    pushMessage("lawyer1", userArg);

    const userRounds = messages
      .filter((m) => m.role === "lawyer1")
      .map((m) => m.text)
      .concat([userArg]);
    const opponentRounds = messages
      .filter((m) => m.role === "lawyer2")
      .map((m) => m.text);

    setUserInput("");
    await saveRound(activeDebateId, round, userArg, "", "");

    pushMessage(
      "judge",
      `Round ${round} — Generating opponent rebuttal...`
    );

    const opponentArg = await generateOpponentFromOpenAI({
      caseDescription,
      judgeProfileText: historyProfile?.judgeText,
      opponentProfileText: historyProfile?.opponentText,
      roundNumber: round,
      prevUserRounds: userRounds.slice(0, -1),
      prevOpponentRounds: opponentRounds,
      userCurrentArg: userArg,
    });

    pushMessage("lawyer2", opponentArg);
    await saveRound(activeDebateId, round, userArg, opponentArg, "");

    pushMessage("judge", "Judge evaluating this round...");

    const judgeFeedback = await judgeEvaluateFromOpenAI({
      caseDescription,
      judgeProfileText: historyProfile?.judgeText,
      userArgCombined: userArg,
      opponentArgCombined: opponentArg,
      roundNumber: round,
      final: false,
    });

    const feedbackText = judgeFeedback?.feedback
      ? `${judgeFeedback.feedback} (preferred: ${judgeFeedback.preferred})`
      : `Judge feedback parsing failed.`;

    pushMessage("judge", feedbackText);
    await saveRound(
      debateId,
      round,
      userArg,
      opponentArg,
      feedbackText
    );

    if (round < MAX_ROUNDS) {
      setRound((r) => r + 1);
      pushMessage(
        "judge",
        `Round ${round + 1} — Please enter your next argument as Lawyer 1.`
      );
    } else {
      // final verdict
      pushMessage(
        "judge",
        "All rounds complete. Asking AI judge for final verdict..."
      );
      const allUser = messages
        .filter((m) => m.role === "lawyer1")
        .map((m) => m.text)
        .concat([userArg]);
      const allOpp = messages
        .filter((m) => m.role === "lawyer2")
        .map((m) => m.text)
        .concat([opponentArg]);

      const userCombined = allUser
        .map((t, i) => `Round ${i + 1}: ${t}`)
        .join("\n");
      const oppCombined = allOpp
        .map((t, i) => `Round ${i + 1}: ${t}`)
        .join("\n");

      const finalVerdict = await judgeEvaluateFromOpenAI({
        caseDescription,
        judgeProfileText: historyProfile?.judgeText,
        userArgCombined: userCombined,
        opponentArgCombined: oppCombined,
        final: true,
      });

      pushMessage(
        "judge",
        `🏆 Final Verdict\nWinner: ${finalVerdict.winner}\nReason: ${finalVerdict.reason}`
      );

      try {
        await saveRound(
          activeDebateId,
          MAX_ROUNDS,
          allUser[MAX_ROUNDS - 1] || "",
          allOpp[MAX_ROUNDS - 1] || "",
          `Final verdict: ${finalVerdict.winner} — ${finalVerdict.reason}`
        );
      } catch (e) {
        console.warn(
          "Could not save final verdict to backend:",
          e
        );
      }

      setRunning(false);
      setDebateId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['left','right','bottom']}>
      <Text style={styles.header}>AI Courtroom — Chat</Text>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={(headerHeight || 0) + (insets?.top || 0) + 12}
      >
        <KeyboardAwareScrollView
          ref={scrollRef}
          style={styles.chatArea}
          keyboardShouldPersistTaps="handled"
          enableOnAndroid
          enableAutomaticScroll
          keyboardOpeningTime={0}
          extraScrollHeight={220}
          contentContainerStyle={{
            padding: 12,
            paddingBottom: 20,
          }}
        >
          {messages.map((m) => (
            <View
              key={m.id}
              style={[
                styles.msgRow,
                m.role === "lawyer1" || m.role === "lawyer2"
                  ? styles.alignRight
                  : styles.alignLeft,
              ]}
            >
              <View
                style={[
                  styles.msgBubble,
                  m.role === "judge"
                    ? styles.judgeBubble
                    : m.role === "lawyer1"
                    ? styles.l1Bubble
                    : m.role === "lawyer2"
                    ? styles.l2Bubble
                    : styles.systemBubble,
                ]}
              >
                <Text style={styles.msgRole}>
                  {m.role === "judge"
                    ? "👨‍⚖️ Judge"
                    : m.role === "lawyer1"
                    ? "🧑‍⚖️ You (Lawyer 1)"
                    : m.role === "lawyer2"
                    ? "🧑‍💼 Opponent (Lawyer 2)"
                    : "📄 System"}
                </Text>
                <Text style={styles.msgText}>{m.text}</Text>
              </View>
            </View>
          ))}
        </KeyboardAwareScrollView>

        {running && !hearingLoading && (
          <View style={styles.inputFooter}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <Text style={styles.inputLabel}>
                Round {round} — Your argument (Lawyer 1)
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchableOpacity
                  style={[
                    styles.micBtn,
                    (isRecording || transcribing) && { backgroundColor: "#ef4444" }
                  ]}
                  onPress={toggleRecording}
                  disabled={transcribing}
                >
                  {transcribing ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Ionicons 
                      name={isRecording ? "stop-circle" : "mic"} 
                      size={18} 
                      color="#fff" 
                    />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.generateBtn,
                    generatingArg && { opacity: 0.6 }
                  ]}
                  onPress={generateArgument}
                  disabled={generatingArg}
                >
                  {generatingArg ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.generateBtnText}>✨ AI Generate</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
            <TextInput
              style={[styles.caseInput, { minHeight: 70 }]}
              multiline
              placeholder={`Type your Round ${round} argument here...`}
              value={userInput}
              onChangeText={setUserInput}
              maxLength={1000}
            />
            <View style={styles.inputActions}>
              <TouchableOpacity
                style={[
                  styles.btn,
                  {
                    backgroundColor: "#2c3e50",
                    marginRight: 10,
                  },
                ]}
                onPress={submitUserArgument}
              >
                <Text style={styles.btnText}>
                  Submit Argument
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.btn,
                  { backgroundColor: "#e0e0e0" },
                ]}
                onPress={() => setUserInput("")}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: "#222" },
                  ]}
                >
                  Clear
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {running && hearingLoading && (
          <View style={styles.loaderFooter}>
            <ActivityIndicator size="small" />
            <Text style={{ marginLeft: 8 }}>Preparing hearing preview...</Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FB" },
  header: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E6EAF2",
    backgroundColor: "#F5F7FB",
  },
  chatArea: { flex: 1 },
  msgRow: { width: "100%", marginVertical: 6 },
  alignLeft: { alignItems: "flex-start" },
  alignRight: { alignItems: "flex-end" },
  msgBubble: {
    maxWidth: "84%",
    borderRadius: 12,
    padding: 10,
  },
  judgeBubble: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E8ECF3",
  },
  l1Bubble: { backgroundColor: "#DCF7E6" },
  l2Bubble: { backgroundColor: "#E8EFFF" },
  systemBubble: { backgroundColor: "#FFF7E6" },
  msgRole: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
    color: "#4b5563",
  },
  msgText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#111827",
  },
  inputFooter: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 8,
    backgroundColor: "#F5F7FB",
    borderTopWidth: 1,
    borderTopColor: "#E6EAF2",
  },
  inputLabel: { fontWeight: "700", marginBottom: 6 },
  inputActions: {
    flexDirection: "row",
    marginTop: 8,
  },
  loaderFooter: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#F5F7FB",
    borderTopWidth: 1,
    borderTopColor: "#E6EAF2",
    flexDirection: "row",
    alignItems: "center",
  },
  generateBtn: {
    backgroundColor: "#7c3aed",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  generateBtnText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  micBtn: {
    backgroundColor: "#10b981",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 38,
  },
  caseInput: {
    minHeight: 70,
    maxHeight: 160,
    borderWidth: 1,
    borderColor: "#E6EAF2",
    borderRadius: 10,
    padding: 10,
    backgroundColor: "#FAFCFF",
    textAlignVertical: "top",
  },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
});

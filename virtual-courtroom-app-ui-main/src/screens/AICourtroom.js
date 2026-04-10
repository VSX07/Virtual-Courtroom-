// src/screens/AICourtroom.js
import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { API_BASE } from "../config/api";

export default function AICourtroom({ navigation, route }) {
  const { caseType } = route.params || { caseType: "General" };
  const headerHeight = useHeaderHeight();

  const [judges, setJudges] = useState([]);
  const [opponents, setOpponents] = useState([]);
  const [selectedJudge, setSelectedJudge] = useState(null);
  const [selectedOpponent, setSelectedOpponent] = useState(null);
  const [caseDescription, setCaseDescription] = useState("");
  const [loadingMeta, setLoadingMeta] = useState(true);

  useEffect(() => {
    fetchMeta();
  }, []);

  async function fetchMeta() {
    try {
      setLoadingMeta(true);
      const [jRes, oRes] = await Promise.all([
        fetch(`${API_BASE}/api/court/judges`),
        fetch(`${API_BASE}/api/court/lawyers`),
      ]);

      let jdata = [];
      let odata = [];

      if (jRes.ok) {
        jdata = await jRes.json().catch(() => []);
      }
      if (oRes.ok) {
        odata = await oRes.json().catch(() => []);
      }

      // If backend returns an object with a message instead of array, fallback
      if (!Array.isArray(jdata)) jdata = [];
      if (!Array.isArray(odata)) odata = [];

      // Fallbacks if lists are empty (e.g. 404 from backend Pinecone)
      if (jdata.length === 0) {
        jdata = [{ id: 1, name: "AI AI-Judge Desktop", bio: "Standard Unbiased AI Judge" }];
      }
      if (odata.length === 0) {
        odata = [{ id: 2, name: "AI Opponent Lawyer", bio: "Fierce AI Opponent powered by Groq" }];
      }

      setJudges(jdata);
      setOpponents(odata);
    } catch (e) {
      console.error("fetchMeta error:", e);
      // Fallback if complete network failure
      setJudges([{ id: 1, name: "AI Judge", bio: "Standard Unbiased AI Judge" }]);
      setOpponents([{ id: 2, name: "AI Opponent Lawyer", bio: "Fierce AI Opponent" }]);
    } finally {
      setLoadingMeta(false);
    }
  }

  const renderSelector = (title, list, selected, setSelected) => (
    <View style={styles.selectorBox}>
      <Text style={styles.selectorTitle}>{title}</Text>
      <FlatList
        data={list}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(it) => String(it.id)}
        renderItem={({ item }) => {
          const isSel = selected?.id === item.id;
          return (
            <TouchableOpacity
              onPress={() => setSelected(item)}
              style={[styles.itemChip, isSel ? styles.itemChipActive : null]}
            >
              <Text
                style={[
                  styles.itemText,
                  isSel ? styles.itemTextActive : null,
                ]}
              >
                {item.name}
              </Text>
              {item.bio ? (
                <Text style={styles.itemSub}>
                  {item.bio.slice(0, 60)}
                  {item.bio.length > 60 ? "…" : ""}
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );

  const onStart = () => {
    if (!selectedJudge || !selectedOpponent) {
      Alert.alert(
        "Select judge and opponent",
        "Please pick both a judge and an opponent to continue."
      );
      return;
    }
    if (!caseDescription.trim()) {
      Alert.alert(
        "Case description required",
        "Please describe the case briefly before starting."
      );
      return;
    }

    navigation.navigate("AICourtroomChat", {
      selectedJudge,
      selectedOpponent,
      caseDescription,
      caseType,
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['left','right','bottom']}>
      <Text style={styles.header}>AI Courtroom — {caseType}</Text>
      <Text
        style={{
          textAlign: "center",
          color: "#666",
          fontSize: 12,
          marginTop: 6,
        }}
      >
        API_BASE: {API_BASE}
      </Text>

      {loadingMeta ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={{ marginTop: 8 }}>
            Loading judges and opponents...
          </Text>
        </View>
      ) : (
        <>
          {renderSelector(
            "Choose Judge",
            judges,
            selectedJudge,
            setSelectedJudge
          )}
          {renderSelector(
            "Choose Opponent Lawyer",
            opponents,
            selectedOpponent,
            setSelectedOpponent
          )}

          <View style={styles.caseBox}>
            <Text style={styles.caseLabel}>Case Description</Text>
            <TextInput
              style={styles.caseInput}
              placeholder="Briefly describe the case facts..."
              multiline
              value={caseDescription}
              onChangeText={setCaseDescription}
              maxLength={1200}
            />

            <View
              style={{
                flexDirection: "row",
                marginTop: 10,
                columnGap: 12,
              }}
            >
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: "#2c3e50" }]}
                onPress={onStart}
              >
                <Text style={styles.btnText}>Start Chat</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.btn,
                  { backgroundColor: "#e0e0e0" },
                ]}
                onPress={() => {
                  setCaseDescription("");
                  setSelectedJudge(null);
                  setSelectedOpponent(null);
                }}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: "#222" },
                  ]}
                >
                  Reset
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FB" },
  header: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 0,
    borderBottomWidth: 1,
    borderBottomColor: "#E6EAF2",
    backgroundColor: "#F5F7FB",
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  selectorBox: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#eef2f6",
  },
  selectorTitle: { fontSize: 14, fontWeight: "700", marginBottom: 8 },
  itemChip: {
    backgroundColor: "#fff",
    padding: 10,
    marginRight: 10,
    borderRadius: 10,
    width: 200,
    elevation: 1,
  },
  itemChipActive: { borderWidth: 2, borderColor: "#2c3e50" },
  itemText: { fontWeight: "700", color: "#34495e" },
  itemTextActive: { color: "#2c3e50" },
  itemSub: { fontSize: 12, color: "#6b7280", marginTop: 6 },
  caseBox: {
    padding: 12,
    backgroundColor: "#fff",
    margin: 12,
    borderRadius: 10,
    elevation: 1,
  },
  caseLabel: { fontSize: 13, fontWeight: "700", marginBottom: 8 },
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

// src/screens/CourtSelectionScreen.js
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API_BASE } from "../config/api";

export default function CourtSelectionScreen({ navigation, route }) {
  const caseType = route?.params?.caseType || "General";

  const [judges, setJudges] = useState([]);
  const [opponents, setOpponents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedJudge, setSelectedJudge] = useState(null);
  const [selectedOpponent, setSelectedOpponent] = useState(null);
  const [caseDescription, setCaseDescription] = useState("");

  useEffect(() => {
    loadMeta();
  }, []);

  async function loadMeta() {
    try {
      setLoading(true);
      const [jRes, oRes] = await Promise.all([
        fetch(`${API_BASE}/api/court/judges`),
        fetch(`${API_BASE}/api/court/opponents`),
      ]);

      setJudges(await jRes.json());
      setOpponents(await oRes.json());
    } catch (e) {
      Alert.alert("Error", "Unable to fetch judges or opponents");
    } finally {
      setLoading(false);
    }
  }

  const renderList = (label, list, selected, setSelected) => (
    <View style={styles.selectorBox}>
      <Text style={styles.selectorTitle}>{label}</Text>

      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={list}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => {
          const isActive = selected?.id === item.id;
          return (
            <TouchableOpacity
              style={[styles.personChip, isActive && styles.activeChip]}
              onPress={() => setSelected(item)}
            >
              <Text style={[styles.personName, isActive && styles.activePersonName]}>
                {item.name}
              </Text>
              {item.bio ? (
                <Text style={styles.personBio}>
                  {item.bio.slice(0, 55)}{item.bio.length > 55 ? "…" : ""}
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );

  const startSimulation = () => {
    if (!selectedJudge || !selectedOpponent) {
      return Alert.alert("Error", "Please select judge and opponent");
    }
    if (!caseDescription.trim()) {
      return Alert.alert("Error", "Please enter case description");
    }

    navigation.navigate("AICourtroomChat", {
      caseType,
      caseDescription,
      selectedJudge,
      selectedOpponent,
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={{ marginTop: 6 }}>Loading judges and lawyers…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.heading}>AI Courtroom — {caseType}</Text>

      {renderList("Choose Judge", judges, selectedJudge, setSelectedJudge)}
      {renderList("Choose Opponent Lawyer", opponents, selectedOpponent, setSelectedOpponent)}

      <View style={styles.caseBox}>
        <Text style={styles.caseLabel}>Case Description</Text>
        <TextInput
          style={styles.caseInput}
          placeholder="Enter case details..."
          multiline
          value={caseDescription}
          onChangeText={setCaseDescription}
        />
      </View>

      <TouchableOpacity style={styles.startBtn} onPress={startSimulation}>
        <Text style={styles.startText}>Start Courtroom Simulation</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FB", padding: 16 },
  heading: { fontSize: 20, fontWeight: "700", marginBottom: 20, textAlign: "center" },

  center: { flex: 1, justifyContent: "center", alignItems: "center" },

  selectorBox: { marginBottom: 20 },
  selectorTitle: { fontWeight: "700", marginBottom: 8 },

  personChip: {
    backgroundColor: "#fff",
    padding: 12,
    borderRadius: 10,
    width: 200,
    marginRight: 12,
    elevation: 1,
  },
  activeChip: {
    borderWidth: 2,
    borderColor: "#2c3e50",
  },
  personName: { fontWeight: "700", color: "#333" },
  activePersonName: { color: "#2c3e50" },
  personBio: { fontSize: 12, color: "#666", marginTop: 4 },

  caseBox: {
    backgroundColor: "#fff",
    padding: 12,
    borderRadius: 10,
    elevation: 1,
    marginBottom: 20,
  },
  caseLabel: { fontWeight: "700", marginBottom: 6 },
  caseInput: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 10,
    textAlignVertical: "top",
  },

  startBtn: {
    backgroundColor: "#2c3e50",
    padding: 14,
    borderRadius: 12,
  },
  startText: { color: "#fff", fontWeight: "700", textAlign: "center" },
});

import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, ScrollView } from 'react-native';
import { API_BASE } from '../config/api';

export default function AuditingScreen() {
  const [evidenceText, setEvidenceText] = useState('');
  const [hashResult, setHashResult] = useState('');
  const [verifyText, setVerifyText] = useState('');
  const [originalHash, setOriginalHash] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  const hashEvidence = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/audit/hash`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ evidence: evidenceText })
      });
      const data = await res.json();
      if (!res.ok) throw new Error();
      setHashResult(data.hash);
    } catch {
      setHashResult('Error generating hash');
    }
  };

  const verifyEvidence = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/audit/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ evidence: verifyText, originalHash })
      });
      const data = await res.json();
      if (!res.ok) throw new Error();
      setVerifyResult(data.isAuthentic ? 'Authentic (No tampering)' : 'Tampered!');
    } catch {
      setVerifyResult('Verification Error');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Tamper-Proof Evidence Auditing</Text>
      
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>1. Secure Evidence (Hashing)</Text>
        <TextInput
          style={styles.inputArea}
          multiline
          placeholder="Enter evidence string to secure..."
          value={evidenceText}
          onChangeText={setEvidenceText}
        />
        <Button title="Generate Cryptographic Hash" onPress={hashEvidence} />
        {hashResult ? <Text style={styles.hashText}>Hash: {hashResult}</Text> : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>2. Verify Evidence</Text>
        <TextInput
          style={styles.inputArea}
          multiline
          placeholder="Re-enter evidence text to verify..."
          value={verifyText}
          onChangeText={setVerifyText}
        />
        <TextInput
          style={styles.input}
          placeholder="Enter original hash..."
          value={originalHash}
          onChangeText={setOriginalHash}
        />
        <Button title="Verify Authenticity" onPress={verifyEvidence} />
        {verifyResult ? (
          <Text style={[styles.verifyText, verifyResult.includes('Tampered') ? { color: 'red' } : { color: 'green' }]}>
            Status: {verifyResult}
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: '#f2f5f9', flexGrow: 1 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
  section: { backgroundColor: '#fff', padding: 15, borderRadius: 10, marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  inputArea: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 10, height: 80, marginBottom: 10 },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 10, marginBottom: 10 },
  hashText: { marginTop: 10, fontWeight: 'bold', color: '#555', fontSize: 12 },
  verifyText: { marginTop: 10, fontWeight: 'bold', fontSize: 16 }
});

import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, ActivityIndicator } from 'react-native';
import { API_BASE } from '../config/api';

export default function TranslateScreen() {
  const [text, setText] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Hindi');
  const [translatedText, setTranslatedText] = useState('');
  const [loading, setLoading] = useState(false);

  const translateText = async () => {
    if (!text.trim() || !targetLanguage.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, targetLanguage })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Translation failed');
      setTranslatedText(data.translatedText || data.translation || "Success");
    } catch (err) {
      console.error(err);
      setTranslatedText('Failed to translate.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Multi-Lingual AI Translation</Text>
      <TextInput
        style={styles.inputArea}
        multiline
        placeholder="Enter case arguments or history..."
        value={text}
        onChangeText={setText}
      />
      <TextInput
        style={styles.input}
        placeholder="Target Language (e.g. Hindi, Tamil)"
        value={targetLanguage}
        onChangeText={setTargetLanguage}
      />
      <Button title="Translate" onPress={translateText} />
      
      {loading && <ActivityIndicator style={{ marginTop: 20 }} />}

      {translatedText ? (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>Translation:</Text>
          <Text>{translatedText}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#f2f5f9' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
  inputArea: { backgroundColor: '#fff', borderRadius: 8, padding: 15, height: 120, marginBottom: 15, borderWidth: 1, borderColor: '#ccc' },
  input: { backgroundColor: '#fff', borderRadius: 8, padding: 15, marginBottom: 15, borderWidth: 1, borderColor: '#ccc' },
  resultBox: { marginTop: 20, backgroundColor: '#d9fce3', padding: 15, borderRadius: 8 },
  resultTitle: { fontWeight: 'bold', marginBottom: 5 }
});

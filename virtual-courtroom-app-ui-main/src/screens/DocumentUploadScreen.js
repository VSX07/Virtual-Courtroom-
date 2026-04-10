import React, { useState } from 'react';
import { View, Text, StyleSheet, Button, ActivityIndicator, Alert, ScrollView } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { API_BASE } from '../config/api';

export default function DocumentUploadScreen() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const pickAndUpload = async () => {
    try {
      const doc = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
      });
      if (doc.canceled) return;

      setLoading(true);
      const file = doc.assets[0];
      const formData = new FormData();
      formData.append('document', {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || 'application/pdf'
      });

      const res = await fetch(`${API_BASE}/api/documents/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/form-data' },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Upload failed');
      
      setResult(data.text || data.extractedText || "Success! PDF parsed.");
    } catch (err) {
      console.error(err);
      Alert.alert('Upload Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Advanced Document Processing</Text>
      <Text style={styles.subtitle}>Upload a PDF to extract verbatim text using OCR/PDF-Parse.</Text>
      
      <Button title="Pick PDF Document" onPress={pickAndUpload} />

      {loading && <ActivityIndicator size="large" style={{ marginTop: 20 }} />}
      
      {result && (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>Extracted Content:</Text>
          <Text style={styles.resultText}>{result}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: '#f2f5f9', flexGrow: 1 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 10 },
  subtitle: { fontSize: 16, marginBottom: 20, color: '#555' },
  resultBox: { marginTop: 20, padding: 15, backgroundColor: '#fff', borderRadius: 8 },
  resultTitle: { fontWeight: 'bold', marginBottom: 10 },
  resultText: { fontSize: 14, color: '#333' }
});

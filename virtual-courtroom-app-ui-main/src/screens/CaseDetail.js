import React from 'react';
import { View, Text, StyleSheet, Button } from 'react-native';

export default function CaseDetail({ route, navigation }) {
  const { caseType } = route.params;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{caseType}</Text>
      <Text style={styles.description}>Details about {caseType} will appear here.</Text>

      <View style={styles.buttonContainer}>
        <Button
          title="Start Classic Courtroom"
          onPress={() => navigation.navigate('VirtualCourtroom', { caseType })}
          color="#007BFF"
        />
        <View style={{ height: 16 }} />
        <Button
          title="Start AI Courtroom"
          onPress={() => navigation.navigate('AICourtroom', { caseType })}
          color="#28a745"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 26, fontWeight: 'bold' },
  description: { marginTop: 16, fontSize: 16, color: '#555', textAlign: 'center' },
  buttonContainer: { marginTop: 30, width: '60%' },
});

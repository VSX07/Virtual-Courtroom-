import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { API_BASE } from '../config/api';

export default function AnalyticsDashboardScreen() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/api/analytics/dashboard`)
      .then(res => res.json())
      .then(json => {
        setData(json);
        setLoading(false);
      })
      .catch(err => {
        console.error('Analytics Error:', err);
        setLoading(false);
      });
  }, []);

  if (loading) return <ActivityIndicator style={{ flex: 1 }} size="large" />;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Analytics Dashboard</Text>
      {data ? (
        <View style={styles.card}>
          <Text style={styles.stat}>Total Cases: {data.totalCases || 'N/A'}</Text>
          <Text style={styles.stat}>Plaintiff Wins: {data.outcomes?.plaintiffWins || 'N/A'}</Text>
          <Text style={styles.stat}>Defendant Wins: {data.outcomes?.defendantWins || 'N/A'}</Text>
          <Text style={styles.stat}>Avg Hearing Duration: {data.avgHearingDuration || 'N/A'}</Text>
          <Text style={styles.stat}>AI Accuracy: {data.aiAccuracy || 'N/A'}</Text>
        </View>
      ) : (
        <Text>Failed to load data.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#f2f5f9' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
  card: { backgroundColor: '#fff', padding: 20, borderRadius: 10, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 5 },
  stat: { fontSize: 16, marginBottom: 10, fontWeight: '600' }
});

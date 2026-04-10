import React, { useLayoutEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ScrollView } from 'react-native';
import { useDispatch } from 'react-redux';
import { logout } from '../features/auth/auhtSlice';

const caseCategories = [
  { id: '1', title: 'Criminal Case' },
  { id: '2', title: 'Civil Case' },
  { id: '3', title: 'Family Case' },
  { id: '4', title: 'Cyber Crime Case' },
  { id: '5', title: 'Property Dispute' },
];

export default function HomePage({ navigation }) {
  const dispatch = useDispatch();

  const handleLogout = useCallback(() => {
    dispatch(logout());
  }, [dispatch]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity onPress={handleLogout} style={{ paddingHorizontal: 8 }}>
          <Text style={{ color: '#e53935', fontWeight: '700' }}>Logout</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, handleLogout]);

  const renderCaseItem = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => navigation.navigate('CaseDetail', { caseType: item.title })}
    >
      <Text style={styles.caseTitle}>{item.title}</Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.header}>Virtual Courtroom</Text>

      <View style={styles.toolsContainer}>
        <Text style={styles.sectionTitle}>Dashboard & Tools</Text>
        <TouchableOpacity style={styles.toolCard} onPress={() => navigation.navigate('AnalyticsDashboard')}>
          <Text style={styles.toolTitle}>📊 Analytics Dashboard</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolCard} onPress={() => navigation.navigate('DocumentUpload')}>
          <Text style={styles.toolTitle}>📄 Process Document (OCR/PDF)</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolCard} onPress={() => navigation.navigate('TranslateScreen')}>
          <Text style={styles.toolTitle}>🌐 Multi-lingual AI Translation</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolCard} onPress={() => navigation.navigate('AuditingScreen')}>
          <Text style={styles.toolTitle}>🔒 Tamper-Proof Evidence</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Case Types</Text>
      <FlatList
        data={caseCategories}
        renderItem={renderCaseItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        scrollEnabled={false}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f2f5f9', paddingTop: 20, paddingHorizontal: 20 },
  header: { fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 20, color: '#2c3e50' },
  sectionTitle: { fontSize: 20, fontWeight: 'bold', color: '#34495e', marginBottom: 10 },
  toolsContainer: { marginBottom: 10 },
  toolCard: { backgroundColor: '#eef2fb', padding: 15, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: '#d0d9eb' },
  toolTitle: { fontSize: 16, fontWeight: '600', color: '#2c3e50' },
  list: { paddingBottom: 20 },
  card: {
    backgroundColor: '#ffffff',
    padding: 20,
    borderRadius: 12,
    marginBottom: 15,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  caseTitle: { fontSize: 18, fontWeight: '600', color: '#34495e' },
  logoutBtn: {
    alignSelf: 'flex-end',
    backgroundColor: '#ffe5e5',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 10,
  },
  logoutText: { color: '#e53935', fontWeight: '700' },
});


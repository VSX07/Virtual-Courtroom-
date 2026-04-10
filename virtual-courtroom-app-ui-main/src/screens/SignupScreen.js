// screens/SignupScreen.js
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { signup } from '../features/auth/auhtSlice'; // ✅ fixed typo

export default function SignupScreen({ navigation }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [securePwd, setSecurePwd] = useState(true);
  const [secureConfirm, setSecureConfirm] = useState(true);
  const [role, setRole] = useState('Client');

  const dispatch = useDispatch();
  const { status, error } = useSelector((s) => s.auth);

  const onSignup = async () => {
    if (!name.trim() || !email.trim() || !password.trim() || !confirm.trim()) {
      Alert.alert('Missing info', 'Please fill all fields.');
      return;
    }

    if (password !== confirm) {
      Alert.alert('Password mismatch', 'Passwords do not match.');
      return;
    }

    try {
      console.log("📝 Attempting signup:", email, "Role:", role);

      const res = await dispatch(signup({ name, email, password, role }));

      console.log("✅ Signup response:", res);

      if (res?.meta?.requestStatus === "fulfilled") {
        Alert.alert("Success", "Account created successfully");
        // State change to authenticated will route user automatically
      } else {
        Alert.alert("Error", res?.payload || "Signup failed");
      }

    } catch (err) {
      console.log("❌ Signup error:", err);
      Alert.alert("Error", "Network error. Check backend connection.");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Create account</Text>

      <TextInput
        style={styles.input}
        placeholder="Full name"
        value={name}
        onChangeText={setName}
      />

      <Text style={styles.label}>Select Role:</Text>
      <View style={styles.roleContainer}>
        {['Admin', 'Judge', 'Lawyer', 'Client'].map(r => (
          <TouchableOpacity 
            key={r} 
            style={[styles.roleBtn, role === r && styles.roleBtnActive]} 
            onPress={() => setRole(r)}
          >
            <Text style={[styles.roleText, role === r && styles.roleTextActive]}>{r}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={styles.input}
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      <TextInput
        style={styles.input}
        placeholder="Password"
        secureTextEntry={securePwd}
        value={password}
        onChangeText={setPassword}
      />

      <TouchableOpacity onPress={() => setSecurePwd(s => !s)}>
        <Text style={styles.linkText}>
          {securePwd ? 'Show' : 'Hide'} password
        </Text>
      </TouchableOpacity>

      <TextInput
        style={styles.input}
        placeholder="Confirm password"
        secureTextEntry={secureConfirm}
        value={confirm}
        onChangeText={setConfirm}
      />

      <TouchableOpacity onPress={() => setSecureConfirm(s => !s)}>
        <Text style={styles.linkText}>
          {secureConfirm ? 'Show' : 'Hide'} confirm
        </Text>
      </TouchableOpacity>

      {/* Loader */}
      {status === 'loading' ? (
        <ActivityIndicator size="large" style={{ marginTop: 16 }} />
      ) : (
        <TouchableOpacity style={styles.primaryBtn} onPress={onSignup}>
          <Text style={styles.primaryBtnText}>Sign up</Text>
        </TouchableOpacity>
      )}

      {/* Redux error */}
      {error ? (
        <Text style={{ color: 'red', marginTop: 10 }}>
          {error}
        </Text>
      ) : null}

      <View style={styles.row}>
        <Text style={styles.muted}>Already have an account? </Text>
        <TouchableOpacity onPress={() => navigation.navigate('Login')}>
          <Text style={styles.linkText}>Sign in</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f2f5f9',
    padding: 20,
    justifyContent: 'center'
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    color: '#2c3e50',
    marginBottom: 20
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  label: { fontWeight: '600', marginBottom: 8, color: '#333' },
  roleContainer: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 15, justifyContent: 'space-between' },
  roleBtn: { padding: 10, borderWidth: 1, borderColor: '#ccc', borderRadius: 8, width: '48%', marginBottom: 8, alignItems: 'center' },
  roleBtnActive: { backgroundColor: '#2c3e50', borderColor: '#2c3e50' },
  roleText: { color: '#333' },
  roleTextActive: { color: '#fff', fontWeight: 'bold' },
  primaryBtn: {
    backgroundColor: '#2c3e50',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center'
  },
  primaryBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16
  },
  linkText: {
    color: '#2962ff',
    fontWeight: '600'
  },
  muted: {
    color: '#78909c'
  },
});
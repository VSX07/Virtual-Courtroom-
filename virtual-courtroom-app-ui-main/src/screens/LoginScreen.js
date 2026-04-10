// screens/LoginScreen.js
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator
} from 'react-native';
import { useDispatch, useSelector } from "react-redux";
import { login } from "../features/auth/auhtSlice"; // ✅ fixed typo

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [secure, setSecure] = useState(true);

  const dispatch = useDispatch();
  const { status, error } = useSelector((s) => s.auth);

  const onLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Missing info', 'Please enter email and password.');
      return;
    }

    try {
      console.log("🔐 Attempting login with:", email);

      // Dispatch Redux thunk
      const res = await dispatch(login({ email, password }));

      console.log("✅ Login response:", res);

      // Optional: handle success
      if (res?.meta?.requestStatus === "fulfilled") {
        Alert.alert("Success", "Login successful");
      } else {
        Alert.alert("Error", res?.payload || "Login failed");
      }

    } catch (err) {
      console.log("❌ Login error:", err);
      Alert.alert("Error", "Network error. Check backend connection.");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Virtual Courtroom</Text>
      <Text style={styles.subtitle}>Sign in</Text>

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
        secureTextEntry={secure}
        value={password}
        onChangeText={setPassword}
      />

      <TouchableOpacity onPress={() => setSecure(s => !s)}>
        <Text style={styles.linkText}>
          {secure ? 'Show' : 'Hide'} password
        </Text>
      </TouchableOpacity>

      {/* Loader */}
      {status === "loading" ? (
        <ActivityIndicator size="large" color="#2c3e50" style={{ marginTop: 16 }} />
      ) : (
        <TouchableOpacity style={styles.primaryBtn} onPress={onLogin}>
          <Text style={styles.primaryBtnText}>Login</Text>
        </TouchableOpacity>
      )}

      {/* Redux Error */}
      {error ? (
        <Text style={{ color: "red", marginTop: 10 }}>
          {error}
        </Text>
      ) : null}

      <View style={styles.row}>
        <Text style={styles.muted}>Don't have an account? </Text>
        <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
          <Text style={styles.linkText}>Create one</Text>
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
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    color: '#2c3e50',
    marginBottom: 8
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: '#607d8b',
    marginBottom: 24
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
  primaryBtn: {
    backgroundColor: '#2c3e50',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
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
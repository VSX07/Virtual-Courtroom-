// src/features/auth/authSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_BASE } from "../../config/api";

const headers = { "Content-Type": "application/json" };

// ---------------- SIGNUP ----------------
export const signup = createAsyncThunk(
  "auth/signup",
  async ({ name, email, password, role }, { rejectWithValue }) => {
    try {
      console.log("📡 Signup API:", `${API_BASE}/api/auth/signup`);

      const res = await fetch(`${API_BASE}/api/auth/signup`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name, email, password, role }),
      });

      const text = await res.text(); // 👈 important for debugging
      console.log("📩 Raw response:", text);

      const data = JSON.parse(text);

      if (!res.ok) throw new Error(data?.message || "Signup failed");

      await AsyncStorage.setItem("token", data.token);
      await AsyncStorage.setItem("user", JSON.stringify(data.user));

      return data;

    } catch (e) {
      console.log("❌ Signup error:", e);
      return rejectWithValue(e.message || "Network error");
    }
  }
);

// ---------------- LOGIN ----------------
export const login = createAsyncThunk(
  "auth/login",
  async ({ email, password }, { rejectWithValue }) => {
    try {
      console.log("📡 Login API:", `${API_BASE}/api/auth/login`);

      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email, password }),
      });

      const text = await res.text(); // 👈 debug raw response
      console.log("📩 Raw response:", text);

      const data = JSON.parse(text);

      if (!res.ok) throw new Error(data?.message || "Login failed");

      await AsyncStorage.setItem("token", data.token);
      await AsyncStorage.setItem("user", JSON.stringify(data.user));

      return data;

    } catch (e) {
      console.error("❌ Login error:", e);
      return rejectWithValue(e.message || "Network error");
    }
  }
);

// ---------------- RESTORE SESSION ----------------
export const restoreSession = createAsyncThunk("auth/restore", async () => {
  const token = await AsyncStorage.getItem("token");
  const userStr = await AsyncStorage.getItem("user");
  return { token, user: userStr ? JSON.parse(userStr) : null };
});

// ---------------- FETCH PROFILE ----------------
export const fetchMe = createAsyncThunk(
  "auth/me",
  async (_, { getState, rejectWithValue }) => {
    try {
      const token =
        getState().auth.token ||
        (await AsyncStorage.getItem("token"));

      if (!token) throw new Error("No token");

      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data?.message || "Failed to fetch profile");

      await AsyncStorage.setItem("user", JSON.stringify(data.user));

      return data.user;

    } catch (e) {
      return rejectWithValue(e.message);
    }
  }
);

// ---------------- SLICE ----------------
const slice = createSlice({
  name: "auth",
  initialState: {
    token: null,
    user: null,
    status: "idle",
    error: null,
    restored: false,
  },
  reducers: {
    logout(state) {
      state.token = null;
      state.user = null;
      AsyncStorage.multiRemove(["token", "user"]);
    },
  },
  extraReducers: (b) => {
    b.addCase(signup.pending, (s) => {
      s.status = "loading";
      s.error = null;
    })
      .addCase(signup.fulfilled, (s, a) => {
        s.status = "succeeded";
        s.token = a.payload.token;
        s.user = a.payload.user;
      })
      .addCase(signup.rejected, (s, a) => {
        s.status = "failed";
        s.error = a.payload;
      })

      .addCase(login.pending, (s) => {
        s.status = "loading";
        s.error = null;
      })
      .addCase(login.fulfilled, (s, a) => {
        s.status = "succeeded";
        s.token = a.payload.token;
        s.user = a.payload.user;
      })
      .addCase(login.rejected, (s, a) => {
        s.status = "failed";
        s.error = a.payload;
      })

      .addCase(restoreSession.fulfilled, (s, a) => {
        s.token = a.payload.token;
        s.user = a.payload.user;
        s.restored = true;
      })
      .addCase(restoreSession.rejected, (s) => {
        s.restored = true;
      })

      .addCase(fetchMe.fulfilled, (s, a) => {
        s.user = a.payload;
      });
  },
});

export const { logout } = slice.actions;
export default slice.reducer;
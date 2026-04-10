// src/config/api.js
import { Platform } from "react-native";

const ANDROID_EMULATOR = "http://10.0.2.2:3000";
const IOS_SIMULATOR = "http://localhost:3000";
// For a physical device on same Wi-Fi as your laptop:
const PHYSICAL_DEVICE = "http://192.168.29.243:3000";

// Automatically choose correct base URL
export const API_BASE =
  Platform.OS === "android"
    ? ANDROID_EMULATOR
    : IOS_SIMULATOR;

// 👉 If you want to force physical device later, use:
// export const API_BASE = PHYSICAL_DEVICE;
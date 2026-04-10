// src/store/store.js
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../features/auth/auhtSlice";

export const store = configureStore({
  reducer: { auth: authReducer },
});

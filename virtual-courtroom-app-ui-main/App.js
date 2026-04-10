import React, { useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Provider, useDispatch, useSelector } from "react-redux";
import { store } from "./src/store/store";
import { restoreSession } from "./src/features/auth/auhtSlice";
import ChatScreen from "./src/screens/ChatScreen";

import HomePage from "./src/screens/HomePage";
import CaseDetail from "./src/screens/CaseDetail";
import VirtualCourtroom from "./src/screens/VirtualCourtroom";
import LoginScreen from "./src/screens/LoginScreen";
import SignupScreen from "./src/screens/SignupScreen";
import AICourtroom from './src/screens/AICourtroom';
import AICourtroomChat from './src/screens/AICourtroomChat';

// New Features Screens
import AnalyticsDashboardScreen from "./src/screens/AnalyticsDashboardScreen";
import DocumentUploadScreen from "./src/screens/DocumentUploadScreen";
import TranslateScreen from "./src/screens/TranslateScreen";
import AuditingScreen from "./src/screens/AuditingScreen";

const Stack = createNativeStackNavigator();

function RootNavigator() {
  const dispatch = useDispatch();
  const { token, restored } = useSelector((s) => s.auth);

  useEffect(() => {
    dispatch(restoreSession());
  }, [dispatch]);

  if (!restored) return null; // splash/loading if you want

  return (
    <Stack.Navigator screenOptions={{ headerShadowVisible: false }}>
      {!token ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Signup" component={SignupScreen} options={{ title: "Sign up" }} />
        </>
      ) : (
        <>
          <Stack.Screen name="HomePage" component={HomePage} options={{ title: "Cases" }} />
          <Stack.Screen name="CaseDetail" component={CaseDetail} options={{ title: "Case Details" }} />
          <Stack.Screen 
            name="AICourtroom" 
            component={AICourtroom} 
            options={{ title: "AI Courtroom" }} 
          />
          <Stack.Screen name="AICourtroomChat" component={AICourtroomChat} options={{ title: "AI Courtroom — Chat" }} />
          <Stack.Screen 
            name="ChatScreen"                     // ➜ ADD THIS
            component={ChatScreen}
            options={{ title: "Chat" }}
          />
          <Stack.Screen name="VirtualCourtroom" component={VirtualCourtroom} options={{ title: "Virtual Courtroom" }} />
          
          <Stack.Screen name="AnalyticsDashboard" component={AnalyticsDashboardScreen} options={{ title: "Analytics" }} />
          <Stack.Screen name="DocumentUpload" component={DocumentUploadScreen} options={{ title: "Process Document" }} />
          <Stack.Screen name="TranslateScreen" component={TranslateScreen} options={{ title: "AI Translation" }} />
          <Stack.Screen name="AuditingScreen" component={AuditingScreen} options={{ title: "Evidence Audit" }} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </Provider>
  );
}

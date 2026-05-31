import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';

final authStateProvider = StreamProvider<User?>((ref) {
  return FirebaseAuth.instance.authStateChanges();
});

final appThemeProvider = StreamProvider<ThemeMode>((ref) {
  final authState = ref.watch(authStateProvider);
  final user = authState.value;
  if (user == null) {
    return Stream.value(ThemeMode.dark); // Default to dark for logged-out/guest users
  }
  return FirebaseFirestore.instance
      .doc('users/${user.uid}')
      .snapshots()
      .map((snapshot) {
        if (!snapshot.exists || snapshot.data() == null) {
          return ThemeMode.dark;
        }
        final themeStr = snapshot.data()?['theme'] as String?;
        switch (themeStr) {
          case 'light':
            return ThemeMode.light;
          case 'dark':
            return ThemeMode.dark;
          case 'system':
            return ThemeMode.system;
          default:
            return ThemeMode.dark;
        }
      });
});

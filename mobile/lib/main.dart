import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'router/app_router.dart';
import 'firebase_options.dart';
import 'providers/theme_provider.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  runApp(const ProviderScope(child: MSDEVApp()));
}

class MSDEVApp extends ConsumerWidget {
  const MSDEVApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    final themeMode = ref.watch(appThemeProvider).value ?? ThemeMode.dark;

    return MaterialApp.router(
      title: 'MSDEV',
      debugShowCheckedModeBanner: false,
      theme: _buildTheme(Brightness.light),
      darkTheme: _buildTheme(Brightness.dark),
      themeMode: themeMode,
      routerConfig: router,
    );
  }

  ThemeData _buildTheme(Brightness brightness) {
    final base = brightness == Brightness.dark
        ? ThemeData.dark(useMaterial3: true)
        : ThemeData.light(useMaterial3: true);

    final isDark = brightness == Brightness.dark;
    const primaryColor = Color(0xFF6366F1);
    final scaffoldBg = isDark ? const Color(0xFF070B14) : const Color(0xFFF8FAFC);
    final cardBg = isDark ? const Color(0xFF0D1117) : const Color(0xFFFFFFFF);
    final textColor = isDark ? Colors.white : const Color(0xFF0F172A);

    return base.copyWith(
      colorScheme: ColorScheme.fromSeed(
        seedColor: primaryColor,
        brightness: brightness,
        surface: cardBg,
        background: scaffoldBg,
      ),
      scaffoldBackgroundColor: scaffoldBg,
      cardColor: cardBg,
      textTheme: GoogleFonts.ralewayTextTheme(base.textTheme).apply(
        bodyColor: textColor,
        displayColor: textColor,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: cardBg,
        foregroundColor: textColor,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: textColor),
        iconTheme: IconThemeData(color: textColor),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: cardBg,
        selectedItemColor: primaryColor,
        unselectedItemColor: const Color(0xFF64748B),
      ),
      dividerTheme: DividerThemeData(
        color: isDark ? const Color(0x0DFFFFFF) : const Color(0xFFE2E8F0),
        thickness: 1,
      ),
    );
  }
}

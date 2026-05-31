import 'package:flutter/material.dart';
import 'package:local_auth/local_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';

import 'package:go_router/go_router.dart';
import 'package:curved_navigation_bar/curved_navigation_bar.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:google_sign_in/google_sign_in.dart';

class BottomNavIndexNotifier extends Notifier<int> {
  @override
  int build() => 0;
  void setIndex(int i) => state = i;
}

final bottomNavIndexProvider = NotifierProvider<BottomNavIndexNotifier, int>(BottomNavIndexNotifier.new);

class HomeScreen extends ConsumerStatefulWidget {
  final Widget child;
  const HomeScreen({super.key, required this.child});
  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  bool _biometricChecked = false;
  bool _biometricAuthenticated = false;

  @override
  void initState() {
    super.initState();
    _checkBiometrics();
  }

  Future<void> _checkBiometrics() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) {
      if (mounted) setState(() => _biometricChecked = true);
      return;
    }
    
    try {
      final doc = await FirebaseFirestore.instance.doc('users/${user.uid}').get();
      final biometricLogin = doc.data()?['biometricLogin'] ?? false;
      
      if (!biometricLogin) {
        if (mounted) setState(() {
          _biometricAuthenticated = true;
          _biometricChecked = true;
        });
        return;
      }
      
      final auth = LocalAuthentication();
      final isSupported = await auth.isDeviceSupported();
      final canCheck = await auth.canCheckBiometrics;
      if (!isSupported || !canCheck) {
        if (mounted) setState(() {
          _biometricAuthenticated = true;
          _biometricChecked = true;
        });
        return;
      }
      
      final authenticated = await auth.authenticate(
        localizedReason: 'Please authenticate to open MSDev',
        biometricOnly: true,
      );
      
      if (mounted) setState(() {
        _biometricAuthenticated = authenticated;
        _biometricChecked = true;
      });
    } catch (e) {
      if (mounted) setState(() {
        _biometricAuthenticated = false;
        _biometricChecked = true;
      });
    }
  }

  final _items = [
    {'icon': Icons.home_rounded, 'path': '/'},
    {'icon': Icons.folder_outlined, 'path': '/projects'},
    {'icon': Icons.chat_bubble_outline_rounded, 'path': '/messages'},
    {'icon': Icons.notifications_outlined, 'path': '/notifications'},
  ];

  Color get _textPrimary => Theme.of(context).textTheme.bodyLarge?.color ?? Colors.white;
  Color get _textSecondary => (Theme.of(context).textTheme.bodyLarge?.color ?? Colors.white).withValues(alpha: 0.5);

  @override
  Widget build(BuildContext context) {
    if (!_biometricChecked) {
      return Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        body: Center(child: CircularProgressIndicator(color: const Color(0xFF10B981))),
      );
    }
    
    if (!_biometricAuthenticated) {
      return Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.lock_outline, size: 80, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.3)),
              const SizedBox(height: 24),
              Text('App Locked', style: GoogleFonts.raleway(fontSize: 24, fontWeight: FontWeight.bold, color: Theme.of(context).colorScheme.onSurface)),
              const SizedBox(height: 8),
              Text('Authentication required to proceed', style: TextStyle(color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.54))),
              const SizedBox(height: 32),
              ElevatedButton.icon(
                onPressed: _checkBiometrics,
                icon: const Icon(Icons.fingerprint, color: Colors.white),
                label: const Text('Unlock with Biometrics', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF10B981),
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))
                ),
              )
            ],
          ),
        ),
      );
    }

    final selectedIndex = ref.watch(bottomNavIndexProvider);

    final user = FirebaseAuth.instance.currentUser;
    final userPhoto = user?.photoURL;
    final initials = (user?.displayName ?? 'U').isNotEmpty ? (user?.displayName ?? 'U')[0].toUpperCase() : 'U';

    return Scaffold(
      appBar: AppBar(
        elevation: 0,
        title: Row(
          children: [
            Image.asset('assets/images/MSDEV.png', height: 24, width: 24),
            const SizedBox(width: 8),
            Text('MSDev', style: GoogleFonts.raleway(fontSize: 20, fontWeight: FontWeight.w800)),
          ],
        ),
        actions: [
          PopupMenuButton<String>(
            offset: const Offset(0, 40),
            color: Theme.of(context).cardColor,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(color: _textSecondary.withValues(alpha: 0.1)),
            ),
            onSelected: (value) async {
              if (value == 'profile') {
                context.push('/profile');
              } else if (value == 'settings') {
                context.push('/settings');
              } else if (value == 'logout') {
                try {
                  await FirebaseAuth.instance.signOut();
                  try {
                    await GoogleSignIn().signOut();
                  } catch (_) {}
                  if (context.mounted) {
                    context.go('/login');
                  }
                } catch (e) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text('Logout failed: $e')),
                    );
                  }
                }
              }
            },
            itemBuilder: (BuildContext context) => [
              PopupMenuItem<String>(
                value: 'profile',
                child: Row(
                  children: [
                    Icon(Icons.person_outline_rounded, color: _textPrimary.withValues(alpha: 0.8), size: 18),
                    const SizedBox(width: 10),
                    Text('Profile', style: TextStyle(color: _textPrimary, fontSize: 13, fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
              PopupMenuItem<String>(
                value: 'settings',
                child: Row(
                  children: [
                    Icon(Icons.settings_outlined, color: _textPrimary.withValues(alpha: 0.8), size: 18),
                    const SizedBox(width: 10),
                    Text('Settings', style: TextStyle(color: _textPrimary, fontSize: 13, fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
              const PopupMenuDivider(height: 1),
              PopupMenuItem<String>(
                value: 'logout',
                child: Row(
                  children: [
                    const Icon(Icons.logout_rounded, color: Color(0xFFEF4444), size: 18),
                    const SizedBox(width: 10),
                    Text('Logout', style: const TextStyle(color: Color(0xFFEF4444), fontSize: 13, fontWeight: FontWeight.w700)),
                  ],
                ),
              ),
            ],
            child: CircleAvatar(
              radius: 16,
              backgroundColor: const Color(0xFF1E2740),
              backgroundImage: userPhoto != null && !userPhoto.startsWith('/')
                  ? NetworkImage(userPhoto)
                  : (userPhoto != null && userPhoto.startsWith('/') ? AssetImage('assets/images$userPhoto') : null) as ImageProvider?,
              child: userPhoto == null
                  ? Text(initials, style: GoogleFonts.raleway(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white))
                  : null,
            ),
          ),
          const SizedBox(width: 16),
        ],
      ),
      body: widget.child,
      bottomNavigationBar: CurvedNavigationBar(
        index: selectedIndex,
        backgroundColor: Theme.of(context).scaffoldBackgroundColor, // Scaffold background color
        color: Theme.of(context).cardColor, // Nav bar color
        buttonBackgroundColor: const Color(0xFFF59E0B), // Orange floating circle
        height: 65,
        animationDuration: const Duration(milliseconds: 300),
        items: _items.map((item) => Icon(
          item['icon'] as IconData, 
          size: 30, 
          color: Theme.of(context).brightness == Brightness.dark ? Colors.white : const Color(0xFF0F172A),
        )).toList(),
        onTap: (i) {
          ref.read(bottomNavIndexProvider.notifier).setIndex(i);
          context.go(_items[i]['path'] as String);
        },
      ),
    );
  }

  void _showQuickActionsBottomSheet(BuildContext context) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Theme.of(context).cardColor, // Match App theme
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      barrierColor: Colors.black54,
      builder: (BuildContext context) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 20, horizontal: 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Pull handler bar
                Center(
                  child: Container(
                    width: 36,
                    height: 4,
                    decoration: BoxDecoration(
                      color: _textSecondary.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Text(
                  'Quick Actions',
                  style: GoogleFonts.raleway(
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    color: _textPrimary,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'What would you like to create today?',
                  style: TextStyle(
                    fontSize: 13,
                    color: _textSecondary,
                  ),
                ),
                const SizedBox(height: 24),
                
                // Create Project action
                _buildQuickActionItem(
                  context,
                  icon: Icons.folder_copy_rounded,
                  color: const Color(0xFF6366F1), // Indigo
                  title: 'Create Project',
                  description: 'Start a new project space and add members',
                  onTap: () {
                    Navigator.pop(context); // Close the sheet
                    context.push('/create-project'); // Route/navigate
                  },
                ),
                const SizedBox(height: 16),
                
                // Other action: Create Meeting
                _buildQuickActionItem(
                  context,
                  icon: Icons.videocam_rounded,
                  color: const Color(0xFFF59E0B), // Orange
                  title: 'Schedule Meeting',
                  description: 'Choose a project and schedule a new meeting',
                  onTap: () {
                    Navigator.pop(context); // Close the sheet
                    context.push('/projects'); // Navigate to projects first
                  },
                ),
                const SizedBox(height: 16),

                // Other action: Add Task
                _buildQuickActionItem(
                  context,
                  icon: Icons.task_alt_rounded,
                  color: const Color(0xFF10B981), // Green
                  title: 'Create Task',
                  description: 'Add a new task to your project boards',
                  onTap: () {
                    Navigator.pop(context); // Close the sheet
                    context.push('/projects'); // Navigate to projects to open task board
                  },
                ),
                const SizedBox(height: 24),

                // Dismiss button
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context),
                    style: OutlinedButton.styleFrom(
                      side: BorderSide(color: _textSecondary.withValues(alpha: 0.2)),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(10),
                      ),
                      foregroundColor: _textPrimary,
                    ),
                    child: const Text('Cancel', style: TextStyle(fontWeight: FontWeight.w600)),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    ).then((_) {
      // Rebuild to force CurvedNavigationBar back to the active tab index
      if (mounted) {
        setState(() {});
      }
    });
  }

  Widget _buildQuickActionItem(
    BuildContext context, {
    required IconData icon,
    required Color color,
    required String title,
    required String description,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: _textSecondary.withValues(alpha: 0.05),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: _textSecondary.withValues(alpha: 0.1)),
        ),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(icon, color: color, size: 20),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: _textPrimary,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    description,
                    style: TextStyle(
                      fontSize: 11,
                      color: _textSecondary,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              Icons.arrow_forward_ios_rounded,
              size: 14,
              color: _textSecondary,
            ),
          ],
        ),
      ),
    );
  }
}

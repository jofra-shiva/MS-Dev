import 'package:msdev_mobile/widgets/ms_dev_loader.dart';
import 'package:flutter/material.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:local_auth/local_auth.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});
  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _user = FirebaseAuth.instance.currentUser!;
  final _nameCtrl = TextEditingController();
  final _githubCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _obscurePassword = true;
  bool _passwordSaving = false;

  bool _loading = true;
  bool _saving = false;
  bool _isEditing = false;
  bool _emailNotifications = true;
  bool _pushNotifications = false;
  String _selectedTheme = 'dark';
  bool _biometricLogin = false;
  bool _twoFactorAuth = false;
  String _message = '';
  bool _messageIsError = false;

  Color get _textPrimary => Theme.of(context).textTheme.bodyLarge?.color ?? Colors.white;
  Color get _textSecondary => (Theme.of(context).textTheme.bodyLarge?.color ?? Colors.white).withValues(alpha: 0.5);

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    try {
      final snap = await FirebaseFirestore.instance.doc('users/${_user.uid}').get();
      final data = snap.data() ?? {};
      _nameCtrl.text = _user.displayName ?? data['displayName'] ?? '';
      _githubCtrl.text = data['githubUsername'] ?? '';
      _emailNotifications = data['emailNotifications'] ?? true;
      _pushNotifications = data['pushNotifications'] ?? false;
      _selectedTheme = data['theme'] ?? 'dark';
      _biometricLogin = data['biometricLogin'] ?? false;
    } catch (_) {
      _nameCtrl.text = _user.displayName ?? '';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _saveSettings() async {
    setState(() { _saving = true; _message = ''; });
    try {
      await FirebaseFirestore.instance.doc('users/${_user.uid}').update({
        'githubUsername': _githubCtrl.text.trim(),
        'emailNotifications': _emailNotifications,
        'pushNotifications': _pushNotifications,
        'theme': _selectedTheme,
        'biometricLogin': _biometricLogin,
        'updatedAt': FieldValue.serverTimestamp(),
      });
      if (_nameCtrl.text.trim().isNotEmpty) {
        await _user.updateDisplayName(_nameCtrl.text.trim());
      }
      setState(() { _isEditing = false; _message = 'Settings saved successfully!'; _messageIsError = false; });
      Future.delayed(const Duration(seconds: 3), () { if (mounted) setState(() => _message = ''); });
    } catch (e) {
      setState(() { _message = 'Failed to save settings.'; _messageIsError = true; });
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _logout() async {
    await FirebaseAuth.instance.signOut();
    try { await GoogleSignIn().signOut(); } catch (_) {}
    if (mounted) context.go('/login');
  }

  Future<void> _changePassword() async {
    final pwd = _passwordCtrl.text.trim();
    if (pwd.length < 6) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Password must be at least 6 characters long'), backgroundColor: Colors.red),
      );
      return;
    }
    
    setState(() => _passwordSaving = true);
    try {
      await _user.updatePassword(pwd);
      _passwordCtrl.clear();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Password updated successfully!'), backgroundColor: Color(0xFF10B981)),
        );
      }
    } on FirebaseAuthException catch (e) {
      String msg = 'Failed to update password.';
      if (e.code == 'requires-recent-login') {
        msg = 'Sensitive operation. Please re-authenticate (log out and log back in) to change your password.';
      } else if (e.message != null) {
        msg = e.message!;
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(msg), backgroundColor: Colors.red),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error: $e'), backgroundColor: Colors.red),
        );
      }
    } finally {
      if (mounted) setState(() => _passwordSaving = false);
    }
  }

  Future<void> _handleBiometricToggle(bool enable) async {
    if (!enable) {
      setState(() => _biometricLogin = false);
      return;
    }

    final LocalAuthentication auth = LocalAuthentication();
    try {
      final bool isSupported = await auth.isDeviceSupported();
      final bool canCheck = await auth.canCheckBiometrics;

      if (!isSupported || !canCheck) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Biometric authentication is not supported or set up on this device.'),
              backgroundColor: Colors.red,
            ),
          );
        }
        return;
      }

      final bool authenticated = await auth.authenticate(
        localizedReason: 'Please authenticate to enable Biometric Login',
        biometricOnly: true,
        persistAcrossBackgrounding: true,
      );

      if (authenticated) {
        setState(() => _biometricLogin = true);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Biometric Login verified and enabled!'),
              backgroundColor: Color(0xFF10B981),
            ),
          );
        }
      } else {
        setState(() => _biometricLogin = false);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Authentication failed. Biometric Login not enabled.'),
              backgroundColor: Colors.red,
            ),
          );
        }
      }
    } catch (e) {
      setState(() => _biometricLogin = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Biometric authentication error: $e'),
            backgroundColor: Colors.red,
          ),
        );
      }
    }
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _githubCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios, size: 20),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: Text('Settings', style: GoogleFonts.raleway(fontSize: 18, fontWeight: FontWeight.w700)),
        actions: [
          if (!_isEditing)
            TextButton(
              onPressed: () => setState(() => _isEditing = true),
              child: const Text('Edit', style: TextStyle(color: Color(0xFF10B981), fontWeight: FontWeight.w700)),
            )
          else ...[
            TextButton(
              onPressed: () => setState(() => _isEditing = false),
              child: Text('Cancel', style: TextStyle(color: _textSecondary)),
            ),
            TextButton(
              onPressed: _saving ? null : _saveSettings,
              child: _saving
                  ? const SizedBox(width: 16, height: 16, child: MsDevLoader(small: true, color: Color(0xFF10B981)))
                  : const Text('Save', style: TextStyle(color: Color(0xFF10B981), fontWeight: FontWeight.w700)),
            ),
          ],
          const SizedBox(width: 8),
        ],
      ),
      body: _loading
          ? const Center(child: MsDevLoader(color: Color(0xFF10B981)))
          : SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Settings', style: GoogleFonts.raleway(fontSize: 28, fontWeight: FontWeight.w800, color: _textPrimary, letterSpacing: -0.5)),
                  const SizedBox(height: 6),
                  Text('Manage your account preferences', style: TextStyle(color: _textSecondary, fontSize: 14)),
                  const SizedBox(height: 24),

                  // Status message
                  if (_message.isNotEmpty) ...[
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                      decoration: BoxDecoration(
                        color: (_messageIsError ? const Color(0xFFEF4444) : const Color(0xFF10B981)).withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: (_messageIsError ? const Color(0xFFEF4444) : const Color(0xFF10B981)).withValues(alpha: 0.3)),
                      ),
                      child: Text(_message, style: TextStyle(color: _messageIsError ? const Color(0xFFEF4444) : const Color(0xFF10B981), fontWeight: FontWeight.w600, fontSize: 13)),
                    ),
                    const SizedBox(height: 20),
                  ],

                  // Profile card
                  _buildSection(
                    title: 'Profile Details',
                    subtitle: 'Your public information visible to team members',
                    child: Column(
                      children: [
                        // Avatar
                        Center(
                          child: Stack(
                            children: [
                              CircleAvatar(
                                radius: 44,
                                backgroundColor: Theme.of(context).cardColor,
                                backgroundImage: _user.photoURL != null && !_user.photoURL!.startsWith('/')
                                    ? NetworkImage(_user.photoURL!) : null,
                                child: _user.photoURL == null
                                    ? Text((_nameCtrl.text.isNotEmpty ? _nameCtrl.text[0] : 'U').toUpperCase(),
                                        style: GoogleFonts.raleway(fontSize: 32, fontWeight: FontWeight.w800, color: Colors.white))
                                    : null,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 24),
                        _buildField('Display Name', _nameCtrl, hint: 'Your full name'),
                        const SizedBox(height: 16),
                        _buildReadonlyField('Email', _user.email ?? ''),
                      ],
                    ),
                  ),

                  const SizedBox(height: 20),

                  // GitHub
                  _buildSection(
                    title: 'GitHub Integration',
                    subtitle: 'Link your GitHub for activity tracking and commit history',
                    child: _buildFieldWithPrefix(
                      label: 'GitHub Username',
                      controller: _githubCtrl,
                      prefix: 'github.com/',
                      hint: 'username',
                    ),
                  ),

                  const SizedBox(height: 20),

                  // Notifications
                  _buildSection(
                    title: 'Notification Settings',
                    subtitle: 'Control how you want to be notified',
                    child: Column(
                      children: [
                        _buildToggle('Email Notifications', _emailNotifications, (v) => setState(() => _emailNotifications = v)),
                        const SizedBox(height: 12),
                        _buildToggle('Push Notifications', _pushNotifications, (v) => setState(() => _pushNotifications = v)),
                      ],
                    ),
                  ),

                  const SizedBox(height: 20),

                  // Appearance Settings
                  _buildSection(
                    title: 'Appearance',
                    subtitle: 'Customize the application look and feel',
                    child: Column(
                      children: [
                        _buildDropdown(
                          label: 'App Theme',
                          value: _selectedTheme,
                          items: const ['dark', 'light', 'system'],
                          onChanged: _isEditing
                              ? (v) => setState(() => _selectedTheme = v!)
                              : null,
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 20),

                  // Security Settings
                  _buildSection(
                    title: 'Security',
                    subtitle: 'Set or change your account password for VS Code extension sign-in.',
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Biometrics
                        _buildToggle(
                          'Biometric Login',
                          _biometricLogin,
                          _handleBiometricToggle,
                        ),
                        const SizedBox(height: 24),
                        const Divider(),
                        const SizedBox(height: 16),

                        // Password Setup Heading
                        Text(
                          'Set / Change Password',
                          style: GoogleFonts.raleway(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: _textPrimary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Set a password so you can log in with Email & Password in the VS Code extension.',
                          style: TextStyle(
                            color: _textSecondary,
                            fontSize: 12,
                          ),
                        ),
                        const SizedBox(height: 16),

                        // Password Input Field
                        TextField(
                          controller: _passwordCtrl,
                          obscureText: _obscurePassword,
                          enabled: _isEditing,
                          style: TextStyle(color: _textPrimary, fontSize: 14),
                          decoration: InputDecoration(
                            hintText: 'New password (min 6 chars)',
                            hintStyle: TextStyle(color: _textSecondary.withValues(alpha: 0.4)),
                            filled: true,
                            fillColor: _isEditing
                                ? (Theme.of(context).brightness == Brightness.dark ? Theme.of(context).scaffoldBackgroundColor : const Color(0xFFF1F5F9))
                                : _textSecondary.withValues(alpha: 0.05),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide.none),
                            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFF10B981))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                            suffixIcon: IconButton(
                              icon: Icon(
                                _obscurePassword ? Icons.visibility_off : Icons.visibility,
                                color: _textSecondary,
                                size: 18,
                              ),
                              onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                            ),
                          ),
                        ),
                        const SizedBox(height: 16),

                        // Set Password Button
                        SizedBox(
                          width: double.infinity,
                          height: 48,
                          child: ElevatedButton(
                            onPressed: (_isEditing && !_passwordSaving) ? _changePassword : null,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF10B981),
                              foregroundColor: Colors.white,
                              disabledBackgroundColor: Colors.white10,
                              disabledForegroundColor: Colors.white30,
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                            ),
                            child: _passwordSaving
                                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                                : const Text('Set Password', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 32),

                  // Logout
                  SizedBox(
                    width: double.infinity,
                    height: 50,
                    child: TextButton.icon(
                      onPressed: _logout,
                      icon: const Icon(Icons.logout, color: Colors.redAccent),
                      label: const Text('Log Out', style: TextStyle(color: Colors.redAccent, fontSize: 16, fontWeight: FontWeight.w700)),
                      style: TextButton.styleFrom(
                        backgroundColor: Colors.redAccent.withValues(alpha: 0.1),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                  const SizedBox(height: 40),
                ],
              ),
            ),
    );
  }

  Widget _buildSection({required String title, required String subtitle, required Widget child}) {
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: _textSecondary.withValues(alpha: 0.1)),
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: GoogleFonts.raleway(fontSize: 17, fontWeight: FontWeight.w700, color: _textPrimary)),
          const SizedBox(height: 4),
          Text(subtitle, style: TextStyle(color: _textSecondary, fontSize: 12)),
          const SizedBox(height: 20),
          child,
        ],
      ),
    );
  }

  Widget _buildField(String label, TextEditingController ctrl, {String? hint, int maxLines = 1}) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(color: _textSecondary, fontSize: 13, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        TextField(
          controller: ctrl,
          enabled: _isEditing,
          maxLines: maxLines,
          style: TextStyle(color: _textPrimary, fontSize: 14),
          decoration: InputDecoration(
            hintText: hint,
            hintStyle: TextStyle(color: _textSecondary.withValues(alpha: 0.4)),
            filled: true,
            fillColor: _isEditing
                ? (Theme.of(context).brightness == Brightness.dark ? Theme.of(context).scaffoldBackgroundColor : const Color(0xFFF1F5F9))
                : _textSecondary.withValues(alpha: 0.05),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide.none),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFF10B981))),
            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          ),
        ),
      ],
    );
  }

  Widget _buildReadonlyField(String label, String value) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(color: _textSecondary, fontSize: 13, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(color: _textSecondary.withValues(alpha: 0.05), borderRadius: BorderRadius.circular(10)),
          child: Text(value, style: TextStyle(color: _textSecondary, fontSize: 14)),
        ),
      ],
    );
  }

  Widget _buildFieldWithPrefix({required String label, required TextEditingController controller, required String prefix, required String hint}) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(color: _textSecondary, fontSize: 13, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        TextField(
          controller: controller,
          enabled: _isEditing,
          style: TextStyle(color: _textPrimary, fontSize: 14),
          decoration: InputDecoration(
            prefixText: prefix,
            prefixStyle: TextStyle(color: _textSecondary, fontSize: 14),
            hintText: hint,
            hintStyle: TextStyle(color: _textSecondary.withValues(alpha: 0.4)),
            filled: true,
            fillColor: _isEditing
                ? (Theme.of(context).brightness == Brightness.dark ? Theme.of(context).scaffoldBackgroundColor : const Color(0xFFF1F5F9))
                : _textSecondary.withValues(alpha: 0.05),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide.none),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFF10B981))),
            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          ),
        ),
      ],
    );
  }

  Widget _buildToggle(String label, bool value, ValueChanged<bool> onChanged) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: TextStyle(color: _textPrimary, fontSize: 14, fontWeight: FontWeight.w500)),
        Switch(
          value: value,
          onChanged: _isEditing ? onChanged : null,
          activeThumbColor: const Color(0xFF10B981),
          inactiveThumbColor: Colors.white38,
          inactiveTrackColor: Colors.white10,
        ),
      ],
    );
  }

  Widget _buildDropdown({
    required String label,
    required String value,
    required List<String> items,
    required ValueChanged<String?>? onChanged,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(color: _textSecondary, fontSize: 13, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
          decoration: BoxDecoration(
            color: _isEditing
                ? (Theme.of(context).brightness == Brightness.dark ? Theme.of(context).scaffoldBackgroundColor : const Color(0xFFF1F5F9))
                : _textSecondary.withValues(alpha: 0.05),
            borderRadius: BorderRadius.circular(10),
          ),
          child: DropdownButtonHideUnderline(
            child: DropdownButton<String>(
              isExpanded: true,
              value: value,
              dropdownColor: Theme.of(context).cardColor,
              style: TextStyle(color: _textPrimary, fontSize: 14),
              icon: Icon(Icons.keyboard_arrow_down_rounded, color: _textSecondary),
              onChanged: onChanged,
              items: items.map((item) {
                return DropdownMenuItem<String>(
                  value: item,
                  child: Text(item[0].toUpperCase() + item.substring(1)),
                );
              }).toList(),
            ),
          ),
        ),
      ],
    );
  }
}


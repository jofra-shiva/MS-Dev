import 'dart:convert';
import 'dart:io';
import 'package:firebase_auth/firebase_auth.dart';

class AiService {
  // Non-secret backend URL configured via:
  // flutter run --dart-define=API_BASE_URL=https://your-msdev-domain.vercel.app
  // Zero AI provider API keys are stored in the mobile client.
  static const String _apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000',
  );

  static Future<Map<String, dynamic>> analyzeTask(
    String prompt,
    Map<String, dynamic> projectContext,
  ) async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) {
      throw Exception('Please sign in to use AI task creation.');
    }

    final idToken = await user.getIdToken();
    if (idToken == null || idToken.isEmpty) {
      throw Exception('Unable to verify your session. Please sign in again.');
    }

    final normalizedBase = _apiBaseUrl.endsWith('/')
        ? _apiBaseUrl.substring(0, _apiBaseUrl.length - 1)
        : _apiBaseUrl;
    final uri = Uri.parse('$normalizedBase/api/ai-task');

    final client = HttpClient()..connectionTimeout = const Duration(seconds: 15);
    try {
      final request = await client.postUrl(uri);
      request.headers.contentType = ContentType.json;
      request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $idToken');

      final payload = jsonEncode({
        'message': prompt.trim(),
        'client': 'mobile',
        'projectContext': projectContext,
      });
      request.add(utf8.encode(payload));

      final response = await request.close().timeout(const Duration(seconds: 30));
      final body = await response.transform(utf8.decoder).join();
      final decoded = body.isNotEmpty ? jsonDecode(body) : <String, dynamic>{};

      if (response.statusCode < 200 || response.statusCode >= 300) {
        final msg = decoded is Map && decoded['error'] is String
            ? decoded['error'] as String
            : 'AI service failed (${response.statusCode})';
        throw Exception(msg);
      }

      if (decoded is Map && decoded['task'] is Map) {
        return Map<String, dynamic>.from(decoded['task'] as Map);
      }

      throw Exception('Unexpected AI response format.');
    } on SocketException {
      throw Exception('Unable to reach the MSDev AI server. Check your connection.');
    } finally {
      client.close(force: false);
    }
  }
}

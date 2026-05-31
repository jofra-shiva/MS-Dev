import 'dart:convert';
import 'package:google_generative_ai/google_generative_ai.dart';

class AiService {
  // TODO: Replace with your actual Gemini API Key when ready for production!
  static const _apiKey = 'PLACEHOLDER_API_KEY';
  
  static Future<Map<String, dynamic>> analyzeTask(String prompt, Map<String, dynamic> projectContext) async {
    if (_apiKey == 'PLACEHOLDER_API_KEY') {
      // Mock response since no API key is provided yet
      await Future.delayed(const Duration(seconds: 2));
      return {
        'title': 'Mock Task: $prompt',
        'description': 'This is an AI-generated mock description for the task: $prompt. To get real AI results, please put a valid Gemini API Key in ai_service.dart.',
        'taskType': 'improvement',
        'priority': 'high',
        'status': 'pending',
        'module': 'General',
        'tags': ['ai', 'generated'],
      };
    }

    try {
      final model = GenerativeModel(
        model: 'gemini-1.5-flash',
        apiKey: _apiKey,
      );
      
      final sysPrompt = '''You are an expert project manager. Extract a structured task from the user's natural language input.
The input may be in Tanglish, Tamil, English, or a mix.
Return ONLY raw JSON with the following schema:
{
  "title": "Short descriptive title",
  "description": "Detailed description in professional English",
  "taskType": "bug" | "feature" | "improvement",
  "priority": "low" | "medium" | "high" | "urgent",
  "status": "pending",
  "module": "Guessed category/module (e.g. Authentication, UI, Backend)",
  "tags": ["tag1", "tag2"]
}
No markdown formatting, just raw JSON.''';

      final content = [Content.text('$sysPrompt\n\nUser Input: $prompt\nContext: $projectContext')];
      final response = await model.generateContent(content);
      
      final text = response.text ?? '{}';
      // Clean up potential markdown formatting
      final cleanJson = text.replaceAll('```json', '').replaceAll('```', '').trim();
      return jsonDecode(cleanJson);
    } catch (e) {
      throw Exception('Failed to analyze task: $e');
    }
  }
}

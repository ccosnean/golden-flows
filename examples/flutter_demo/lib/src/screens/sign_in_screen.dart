import 'package:flutter/material.dart';
import 'package:flutter_demo/src/screens/products_screen.dart';
import 'package:flutter_demo/src/shop.dart';
import 'package:flutter_demo/src/shop_api.dart';

/// Email first, then the code that was sent to it.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  static const int _codeLength = 6;

  final TextEditingController _email = TextEditingController();
  bool _codeSent = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  /// Runs [request], and shows why when the shop says no.
  Future<void> _ask(Future<void> Function(ShopApi api) request, VoidCallback onDone) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    String? error;
    try {
      await request(ShopScope.of(context).api);
    } on ShopException catch (exception) {
      error = exception.message;
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = error;
    });
    if (error == null) onDone();
  }

  Future<void> _sendCode() =>
      _ask((api) => api.sendCode(_email.text), () => setState(() => _codeSent = true));

  Future<void> _signIn(String code) => _ask(
    (api) => api.signIn(_email.text, code),
    () => Navigator.of(
      context,
    ).pushReplacement(MaterialPageRoute<void>(builder: (_) => const ProductsScreen())),
  );

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 16,
            children: [
              const SizedBox(height: 40),
              Icon(Icons.storefront_outlined, size: 48, color: theme.colorScheme.primary),
              Text(
                _codeSent ? 'Check your email' : 'Welcome to Corner Shop',
                style: theme.textTheme.headlineMedium,
              ),
              Text(
                _codeSent
                    ? 'We sent a $_codeLength digit code to ${_email.text}.'
                    : 'Sign in with your email. There is no password to remember.',
                style: theme.textTheme.bodyLarge,
              ),
              const SizedBox(height: 8),
              if (_codeSent)
                TextField(
                  key: const ValueKey('code'),
                  decoration: InputDecoration(labelText: 'Code', errorText: _error),
                  keyboardType: TextInputType.number,
                  maxLength: _codeLength,
                  onChanged: (code) {
                    if (code.length == _codeLength) _signIn(code);
                  },
                )
              else
                TextField(
                  key: const ValueKey('email'),
                  controller: _email,
                  decoration: InputDecoration(labelText: 'Email', errorText: _error),
                  keyboardType: TextInputType.emailAddress,
                ),
              const Spacer(),
              if (_busy) const LinearProgressIndicator(),
              if (!_codeSent)
                ListenableBuilder(
                  listenable: _email,
                  builder: (context, _) => FilledButton(
                    onPressed: _email.text.contains('@') && !_busy ? _sendCode : null,
                    child: const Text('Continue'),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

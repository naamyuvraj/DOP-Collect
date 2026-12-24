import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData;

import '../data/credentials.dart';
import '../services/otp_service.dart';
import '../theme/app_theme.dart';

/// Reusable modal sheet that displays the 6-digit laptop pairing code.
/// Automatically triggered when requested by the web browser, or shown with high contrast.
class LaptopConnectSheet extends StatefulWidget {
  const LaptopConnectSheet({
    super.key,
    required this.agentId,
    this.initialCode,
    this.autoTriggered = false,
  });

  final String agentId;
  final String? initialCode;
  final bool autoTriggered;

  /// Convenience launcher that loads credentials and pops up the bottom sheet.
  static Future<void> show(
    BuildContext context, {
    String? initialCode,
    bool autoTriggered = false,
  }) async {
    final creds = await Credentials.load();
    final agentId = creds.agentId.trim();
    if (agentId.isEmpty) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
        content: Text('Please sign in with your DOP Agent ID first.'),
      ));
      return;
    }
    if (!context.mounted) return;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => LaptopConnectSheet(
        agentId: agentId,
        initialCode: initialCode,
        autoTriggered: autoTriggered,
      ),
    );
  }

  @override
  State<LaptopConnectSheet> createState() => _LaptopConnectSheetState();
}

class _LaptopConnectSheetState extends State<LaptopConnectSheet> {
  bool _loading = true;
  String? _code;
  String? _error;
  bool _copied = false;
  bool _isPaired = false;
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    if (widget.initialCode != null && widget.initialCode!.trim().isNotEmpty) {
      _loading = false;
      _code = widget.initialCode!.trim();
      _startStatusPolling();
    } else {
      _requestCode();
    }
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    super.dispose();
  }

  void _startStatusPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(milliseconds: 2500), (_) async {
      try {
        final res = await OtpService.getPendingWebCode(agentId: widget.agentId);
        if (!mounted) return;
        if (res != null && res['ok'] == true && res['status'] == 'paired') {
          _pollTimer?.cancel();
          setState(() {
            _isPaired = true;
          });
          await Future.delayed(const Duration(milliseconds: 1600));
          if (mounted && Navigator.of(context).canPop()) {
            Navigator.of(context).pop();
          }
        }
      } catch (_) {}
    });
  }

  Future<void> _requestCode() async {
    setState(() {
      _loading = true;
      _error = null;
      _copied = false;
    });

    try {
      final res = await OtpService.generateWebCode(agentId: widget.agentId);
      if (!mounted) return;
      if (res != null && res['ok'] == true && res['code'] != null) {
        setState(() {
          _loading = false;
          _code = res['code'].toString();
        });
        _startStatusPolling();
      } else {
        setState(() {
          _loading = false;
          _error = res?['error']?.toString() ?? 'Failed to generate code. Try again.';
        });
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Network error. Please check internet connection.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final formattedCode = _code != null && _code!.length == 6
        ? '${_code!.substring(0, 3)}  ${_code!.substring(3)}'
        : (_code ?? '------');

    return Container(
      padding: EdgeInsets.fromLTRB(
        24,
        16,
        24,
        MediaQuery.of(context).viewInsets.bottom + 32,
      ),
      decoration: BoxDecoration(
        color: AppTheme.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        boxShadow: const [
          BoxShadow(
            color: Colors.black38,
            blurRadius: 24,
            offset: Offset(0, -6),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Drag handle
          Center(
            child: Container(
              width: 40,
              height: 4,
              margin: const EdgeInsets.only(bottom: 20),
              decoration: BoxDecoration(
                color: AppTheme.inkMuted.withValues(alpha: 0.3),
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),

          // Header
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: const Color(0xFF171C22),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.laptop_mac_rounded,
                  color: Color(0xFFEDF751),
                  size: 24,
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.autoTriggered
                          ? 'Browser Connection Request'
                          : 'Connect Laptop Workspace',
                      style: AppTheme.display(17, weight: FontWeight.w800),
                    ),
                    Text(
                      'Agent: ${widget.agentId}',
                      style: AppTheme.body(12, color: AppTheme.inkMuted),
                    ),
                  ],
                ),
              ),
              if (_isPaired)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: const Color(0xFF15A06A).withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.check_circle_rounded, size: 14, color: Color(0xFF15A06A)),
                      SizedBox(width: 4),
                      Text(
                        'Connected',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF15A06A),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),

          const SizedBox(height: 20),

          // Main Code Box - Fixed contrast: deep charcoal slate background with vibrant white digits & lime accents
          if (_loading)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 36),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: const Color(0xFF171C22),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(
                  color: const Color(0xFF15A06A).withValues(alpha: 0.3),
                  width: 1.5,
                ),
              ),
              child: const Column(
                children: [
                  SizedBox(
                    width: 28,
                    height: 28,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.5,
                      valueColor: AlwaysStoppedAnimation<Color>(Color(0xFFEDF751)),
                    ),
                  ),
                  SizedBox(height: 14),
                  Text(
                    'Generating secure pairing code…',
                    style: TextStyle(
                      fontSize: 12,
                      color: Color(0xFFCBD5E1),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            )
          else if (_error != null)
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: AppTheme.redSoft,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppTheme.red.withValues(alpha: 0.3)),
              ),
              child: Column(
                children: [
                  Text(_error!, style: AppTheme.body(13, color: AppTheme.red), textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  TextButton.icon(
                    onPressed: _requestCode,
                    icon: const Icon(Icons.refresh, size: 16),
                    label: const Text('Try Again'),
                  ),
                ],
              ),
            )
          else
            Container(
              padding: const EdgeInsets.symmetric(vertical: 22, horizontal: 16),
              decoration: BoxDecoration(
                color: const Color(0xFF171C22),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: _isPaired
                      ? const Color(0xFF15A06A)
                      : const Color(0xFF15A06A).withValues(alpha: 0.4),
                  width: 1.5,
                ),
                boxShadow: const [
                  BoxShadow(
                    color: Colors.black26,
                    blurRadius: 16,
                    offset: Offset(0, 4),
                  ),
                ],
              ),
              child: Column(
                children: [
                  const Text(
                    '6-DIGIT LAPTOP PAIRING CODE',
                    style: TextStyle(
                      color: Color(0xFFEDF751),
                      letterSpacing: 1.4,
                      fontSize: 11,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    formattedCode,
                    style: const TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 38,
                      fontWeight: FontWeight.w900,
                      color: Colors.white,
                      letterSpacing: 6,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          _isPaired ? Icons.check_circle_rounded : Icons.timer_outlined,
                          size: 14,
                          color: _isPaired ? const Color(0xFF15A06A) : const Color(0xFFEDF751),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          _isPaired ? 'Paired successfully with laptop!' : 'Expires in 24 hours',
                          style: TextStyle(
                            color: _isPaired ? const Color(0xFF15A06A) : const Color(0xFFEDF751),
                            fontSize: 11,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: _copied ? const Color(0xFFEDF751) : Colors.white,
                      side: BorderSide(color: Colors.white.withValues(alpha: 0.35)),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    ),
                    onPressed: () {
                      if (_code != null) {
                        Clipboard.setData(ClipboardData(text: _code!));
                        setState(() => _copied = true);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Code copied to clipboard!'), duration: Duration(seconds: 2)),
                        );
                      }
                    },
                    icon: Icon(_copied ? Icons.check_circle : Icons.copy, size: 15),
                    label: Text(
                      _copied ? 'Copied' : 'Copy Code',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                    ),
                  ),
                ],
              ),
            ),

          const SizedBox(height: 18),

          // Instructions list
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppTheme.surfaceSoft,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppTheme.line),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'How to connect on laptop:',
                  style: AppTheme.label(AppTheme.ink).copyWith(fontSize: 11, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 6),
                _stepRow('1', 'Open DOP Collect in your laptop browser.'),
                _stepRow('2', 'Confirm your Agent ID: ${widget.agentId}'),
                _stepRow('3', 'Type the 6-digit code above to connect instantly.'),
              ],
            ),
          ),

          const SizedBox(height: 16),

          Row(
            children: [
              Expanded(
                child: TextButton(
                  onPressed: () {
                    OtpService.dismissWebPairing(agentId: widget.agentId);
                    Navigator.pop(context);
                  },
                  child: Text(
                    'Dismiss',
                    style: AppTheme.body(13, color: AppTheme.inkMuted, weight: FontWeight.w600),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF171C22),
                    foregroundColor: const Color(0xFFEDF751),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                  ),
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Done', style: TextStyle(fontWeight: FontWeight.bold)),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _stepRow(String num, String text) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2.5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 16,
            height: 16,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: AppTheme.inkMuted.withValues(alpha: 0.2),
              shape: BoxShape.circle,
            ),
            child: Text(
              num,
              style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: AppTheme.body(11, color: AppTheme.inkMuted))),
        ],
      ),
    );
  }
}

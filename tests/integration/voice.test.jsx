import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../src/i18n';
import { MockAuthProvider } from '../../src/context/AuthContext';
import VoiceAssistant from '../../src/components/voice/VoiceAssistant';

function renderAssistant(auth = {}) {
  return render(
    <MockAuthProvider value={auth}>
      <MemoryRouter>
        <VoiceAssistant />
      </MemoryRouter>
    </MockAuthProvider>,
  );
}

describe('VoiceAssistant integration', () => {
  const originalSR = window.SpeechRecognition;
  const originalSynth = window.speechSynthesis;
  const originalUtterance = window.SpeechSynthesisUtterance;
  const originalMedia = navigator.mediaDevices;

  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('en');
  });

  afterEach(() => {
    window.SpeechRecognition = originalSR;
    window.speechSynthesis = originalSynth;
    window.SpeechSynthesisUtterance = originalUtterance;
    Object.defineProperty(navigator, 'mediaDevices', { value: originalMedia, configurable: true });
    vi.restoreAllMocks();
  });

  it('opens the assistant, searches real demo parking data in Sitabuldi, switches to Hindi and Marathi, and clears conversation', async () => {
    const user = userEvent.setup();
    renderAssistant();

    await user.click(screen.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }));
    expect(screen.getByRole('dialog', { name: 'ParkSmart AI' })).toBeInTheDocument();

    // English search via text fallback
    const input = screen.getByLabelText('Type a message to ParkSmart AI');
    await user.type(input, 'Parking in Sitabuldi');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(screen.getByText(/Modi No\. 3 Side Lane/)).toBeInTheDocument();
    });

    // Switch to Hindi
    await user.click(screen.getByRole('radio', { name: 'हिन्दी (भारत)' }));
    await waitFor(() => expect(i18n.language).toBe('hi'));
    expect(screen.getByRole('button', { name: 'बोलें' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('ParkSmart AI के लिए संदेश लिखें'), 'पार्किंग शुल्क क्या है?');
    await user.click(screen.getByRole('button', { name: 'संदेश भेजें' }));
    await waitFor(() => {
      expect(screen.getByText(/निश्चित पार्किंग शुल्क सूची/)).toBeInTheDocument();
    });

    // Switch to Marathi
    await user.click(screen.getByRole('radio', { name: 'मराठी (भारत)' }));
    await waitFor(() => expect(i18n.language).toBe('mr'));
    await user.type(screen.getByLabelText('ParkSmart AI साठी संदेश लिहा'), 'सवलत आहे का?');
    await user.click(screen.getByRole('button', { name: 'संदेश पाठवा' }));
    await waitFor(() => {
      expect(screen.getByText(/सवलत किंवा कन्सेशन पात्रता प्रणाली नाही/)).toBeInTheDocument();
    });

    // Clear conversation
    await user.click(screen.getByRole('button', { name: 'संवाद साफ करा' }));
    expect(screen.getByText('पार्किंगसाठी मी तुमची कशी मदत करू?')).toBeInTheDocument();
  });

  it('runs multi-turn request slot-filling and confirmation cancel flow for signed-in driver', async () => {
    const user = userEvent.setup();
    renderAssistant({
      isAuthenticated: true,
      user: { id: 'u1' },
      role: 'driver',
      profile: { id: 'u1', role: 'driver', full_name: 'Asha' },
    });

    await user.click(screen.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }));
    const input = screen.getByLabelText('Type a message to ParkSmart AI');

    await user.type(input, 'Create a parking request');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => {
      expect(screen.getByText(/Which area do you need parking in/)).toBeInTheDocument();
    });

    await user.type(input, 'Sitabuldi');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => {
      expect(screen.getByText(/two-wheeler or a four-wheeler/)).toBeInTheDocument();
    });

    await user.type(input, 'car');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => {
      expect(screen.getByText(/How long do you need parking/)).toBeInTheDocument();
    });

    await user.type(input, '2 hours budget ₹50');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => {
      expect(screen.getByText(/Please confirm this action before I submit it/)).toBeInTheDocument();
    });
    expect(screen.getByText(/120 minutes/)).toBeInTheDocument();

    // Cancel confirmation explicitly
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByText(/Nothing was submitted/)).toBeInTheDocument();
    });
  });

  it('denies unauthorized admin request cleanly for a driver', async () => {
    const user = userEvent.setup();
    renderAssistant({
      isAuthenticated: true,
      user: { id: 'u1' },
      role: 'driver',
      profile: { id: 'u1', role: 'driver', full_name: 'Ravi' },
    });

    await user.click(screen.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }));
    await user.type(screen.getByLabelText('Type a message to ParkSmart AI'), 'Show admin audit log stats');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(screen.getByText(/do not have permission/i)).toBeInTheDocument();
    });
  });

  it('handles microphone permission denial via Permissions API without crashing', async () => {
    const user = userEvent.setup();
    const originalPermissions = navigator.permissions;
    window.SpeechRecognition = class {
      start() {}
      stop() {}
      abort() {}
    };
    Object.defineProperty(navigator, 'permissions', {
      value: {
        query: vi.fn().mockResolvedValue({ state: 'denied' }),
      },
      configurable: true,
    });

    try {
      renderAssistant();
      await user.click(screen.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }));
      await user.click(screen.getByRole('button', { name: 'Speak' }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/Microphone access was denied/i);
      });
      expect(screen.getByLabelText('Type a message to ParkSmart AI')).toBeEnabled();
    } finally {
      Object.defineProperty(navigator, 'permissions', { value: originalPermissions, configurable: true });
    }
  });

  it('opens Voice Diagnostics panel and stays responsive even if TTS never fires onend', async () => {
    const user = userEvent.setup();
    window.speechSynthesis = {
      getVoices: () => [{ name: 'Mock EN-IN', lang: 'en-IN', localService: true }],
      cancel: vi.fn(),
      speak: vi.fn((u) => {
        // Deliberately NEVER call u.onend to simulate Chromium hanging utterance bug
        u.onstart?.();
      }),
      paused: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };

    renderAssistant();
    await user.click(screen.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }));

    // Open diagnostics panel
    await user.click(screen.getByRole('button', { name: 'Toggle voice diagnostics' }));
    expect(screen.getByText('Voice diagnostics')).toBeInTheDocument();
    expect(screen.getAllByText('en-IN').length).toBeGreaterThanOrEqual(2);

    // First message starts hanging TTS
    const input = screen.getByLabelText('Type a message to ParkSmart AI');
    await user.type(input, 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(screen.getByText(/Hello! I am ParkSmart AI/)).toBeInTheDocument());

    // Second message MUST still succeed immediately (TTS must never block input!)
    await user.type(input, 'Parking in Sitabuldi');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(screen.getByText(/Modi No\. 3 Side Lane/)).toBeInTheDocument());
  });

  it('shows unsupported browser fallback and allows text interaction', async () => {
    const user = userEvent.setup();
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;

    renderAssistant();
    await user.click(screen.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }));
    expect(screen.getByText(/Speech recognition is not supported/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Speak' })).toBeDisabled();

    await user.type(screen.getByLabelText('Type a message to ParkSmart AI'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => {
      expect(screen.getByText(/Hello! I am ParkSmart AI/)).toBeInTheDocument();
    });
  });
});

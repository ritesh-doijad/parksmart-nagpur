import { Component } from 'react';
import { useVoiceAssistant } from '../../hooks/useVoiceAssistant';
import VoiceAssistantButton from './VoiceAssistantButton';
import VoiceAssistantPanel from './VoiceAssistantPanel';

/**
 * Isolated error boundary so any unexpected failure inside the voice assistant
 * can never crash the rest of ParkSmart Nagpur.
 */
class VoiceErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    /* intentionally contained to keep main app operational */
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function VoiceAssistantInner() {
  const assistant = useVoiceAssistant();
  return (
    <div className="no-print">
      <VoiceAssistantButton
        open={assistant.open}
        isListening={assistant.isListening}
        isSpeaking={assistant.isSpeaking}
        onClick={assistant.openPanel}
      />
      <VoiceAssistantPanel assistant={assistant} />
    </div>
  );
}

export default function VoiceAssistant() {
  return (
    <VoiceErrorBoundary>
      <VoiceAssistantInner />
    </VoiceErrorBoundary>
  );
}

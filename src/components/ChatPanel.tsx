import { useState, useRef, useEffect, ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, Bot, User, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { conversationApi } from '@/api/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ChatPanelProps {
  className?: string;
  onClose?: () => void;
}

const STARTER_PROMPTS = [
  'Tell me about my progress',
  'What should I learn next?',
  'Summarize my skill gaps',
  'Recommend resources for my next module',
];

/**
 * Lightweight, safe formatter for Gemini markdown-style chat replies:
 * renders paragraphs, bullet/numbered lines, **bold**, `inline code`,
 * [text](url) links, and bare https:// URLs without dangerouslySetInnerHTML.
 */
function renderInlineFormatting(text: string): ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    const mdLinkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (mdLinkMatch) {
      return (
        <a
          key={idx}
          href={mdLinkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline text-primary hover:opacity-80 break-all"
        >
          {mdLinkMatch[1]}
        </a>
      );
    }

    if (/^https?:\/\//.test(part)) {
      const cleaned = part.replace(/[.,;:!?)]+$/, '');
      const trailing = part.slice(cleaned.length);
      return (
        <span key={idx}>
          <a
            href={cleaned}
            target="_blank"
            rel="noopener noreferrer"
            className="underline text-primary hover:opacity-80 break-all"
          >
            {cleaned}
          </a>
          {trailing}
        </span>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-background/60 font-mono text-xs"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <span key={idx}>{part}</span>;
  });
}

function FormattedMessage({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="text-sm leading-relaxed space-y-1.5 break-words">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1" />;
        }
        const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
        if (headingMatch) {
          return (
            <h4 key={i} className="font-semibold text-sm pt-1">
              {renderInlineFormatting(headingMatch[1])}
            </h4>
          );
        }
        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-primary shrink-0">•</span>
              <span className="flex-1">{renderInlineFormatting(bulletMatch[1])}</span>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-primary font-medium shrink-0">{numMatch[1]}</span>
              <span className="flex-1">{renderInlineFormatting(numMatch[2])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineFormatting(trimmed)}</p>;
      })}
    </div>
  );
}

export const ChatPanel = ({ className, onClose }: ChatPanelProps) => {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const loadedSessionRef = useRef<number | null>(null);

  const {
    messages,
    addMessage,
    setMessages,
    conversationId,
    setConversationId,
    selectedModuleId,
    setModuleProgress,
  } = useAppStore();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Load persisted chat history for the active session from the database
  useEffect(() => {
    if (!conversationId || loadedSessionRef.current === conversationId) return;

    let cancelled = false;
    loadedSessionRef.current = conversationId;

    conversationApi
      .getMessages(conversationId)
      .then((history) => {
        if (!cancelled && Array.isArray(history) && history.length > 0) {
          setMessages(history);
        }
      })
      .catch((err) => {
        console.warn('Could not load chat history:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [conversationId, setMessages]);

  const sendText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const userMessage = {
      sender: 'user' as const,
      text: trimmed,
    };

    addMessage(userMessage);
    setInput('');
    setIsLoading(true);

    try {
      const response = await conversationApi.sendMessage(
        conversationId,
        userMessage,
        selectedModuleId
      );

      if (response.roadmap_id && !conversationId) {
        setConversationId(response.roadmap_id);
        loadedSessionRef.current = response.roadmap_id;
      }

      if (response.updated_progress) {
        Object.entries(response.updated_progress).forEach(([modIdx, newStatus]) => {
          const parsedId = Number(modIdx);
          if (!Number.isNaN(parsedId)) {
            setModuleProgress(parsedId, newStatus);
          }
        });
        toast.success('Module progress updated by assistant');
      }

      addMessage({
        id: response.assistant_message_id
          ? String(response.assistant_message_id)
          : undefined,
        sender: 'assistant',
        text: response.reply,
        timestamp: response.timestamp,
      });
    } catch (error: any) {
      const detail =
        error?.response?.data?.detail || 'Failed to get a response from the assistant';
      toast.error(detail);
      addMessage({
        sender: 'assistant',
        text: `Sorry, I ran into an error while processing that request: ${detail}`,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = () => {
    void sendText(input);
  };

  return (
    <Card className={cn('flex flex-col h-[620px] glass overflow-hidden', className)}>
      {/* Header */}
      <div className="p-4 border-b flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Bot className="h-5 w-5 text-primary shrink-0" />
          <div className="min-w-0">
            <h3 className="font-semibold leading-tight truncate">Learning Assistant</h3>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-primary" />
              Gemini • Live DB Access
            </p>
          </div>
        </div>
        {onClose && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8 shrink-0"
            aria-label="Close Learning Assistant"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {messages.length === 0 && !isLoading && (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 space-y-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Bot className="h-6 w-6 text-primary" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Ask me anything about your roadmap</p>
              <p className="text-xs text-muted-foreground">
                I can inspect your progress, explain modules, find saved resources, or update module status.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendText(prompt)}
                  className="text-xs px-3 py-1.5 rounded-full border border-border bg-muted/50 hover:bg-muted transition-colors text-left"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <AnimatePresence>
          {messages.map((message, index) => (
            <motion.div
              key={message.id ?? index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex gap-3 ${
                message.sender === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {message.sender === 'assistant' && (
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
              )}

              <div
                className={`max-w-[82%] p-3 rounded-lg ${
                  message.sender === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted'
                }`}
              >
                {message.sender === 'assistant' ? (
                  <FormattedMessage text={message.text} />
                ) : (
                  <p className="text-sm whitespace-pre-wrap break-words">{message.text}</p>
                )}
              </div>

              {message.sender === 'user' && (
                <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <User className="h-4 w-4 text-secondary" />
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex gap-3"
          >
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <Bot className="h-4 w-4 text-primary" />
            </div>
            <div className="bg-muted p-3 rounded-lg flex items-center gap-2">
              <div className="flex gap-1">
                <div className="w-2 h-2 bg-primary/50 rounded-full animate-bounce" />
                <div
                  className="w-2 h-2 bg-primary/50 rounded-full animate-bounce"
                  style={{ animationDelay: '0.1s' }}
                />
                <div
                  className="w-2 h-2 bg-primary/50 rounded-full animate-bounce"
                  style={{ animationDelay: '0.2s' }}
                />
              </div>
              <span className="text-xs text-muted-foreground">Thinking with Gemini...</span>
            </div>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t shrink-0">
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask about your progress, modules, or resources..."
            disabled={isLoading}
          />
          <Button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
};

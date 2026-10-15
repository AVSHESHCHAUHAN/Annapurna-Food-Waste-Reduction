import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { ChatBubble, TypingIndicator } from '../../components/ai/ChatBubble';
import { RecipeCard } from '../../components/ai/RecipeCard';
import { FoodCard } from '../../components/food/FoodCard';
import { useInventory } from '../../hooks/useInventory';
import { aiApi, type AIReply } from '../../services/api/aiApi';
import { HttpError } from '../../services/api/client';
import { SUGGESTED_PROMPTS } from '../../services/mock/mockAI';
import { ENV } from '../../config/env';

type Message = { id: string; role: 'user' | 'assistant'; text: string; reply?: AIReply };

export default function AnnapurnaAIScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const { items, loading: inventoryLoading } = useInventory();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const askedOpening = useRef(false);

  // A question can be handed in from the home screen, so the user lands
  // mid-conversation rather than on an empty box.
  useEffect(() => {
    if (params.q && !askedOpening.current) {
      askedOpening.current = true;
      send(String(params.q));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.q]);

  async function send(question: string) {
    const text = question.trim();
    if (!text || thinking) return;

    setInput('');
    setMessages((m) => [...m, { id: `u_${Date.now()}`, role: 'user', text }]);
    setThinking(true);
    scrollToEnd();

    let answer: Message;
    try {
      const reply = await aiApi.ask(text, items);
      answer = { id: `a_${Date.now()}`, role: 'assistant', text: reply.text, reply };
    } catch (err) {
      // The server's messages are written for people ("The assistant is not
      // configured on this server yet."), so they can be shown as they are.
      // Anything else is a bug or a dead connection: say so plainly.
      answer = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text:
          err instanceof HttpError
            ? err.message
            : 'Something went wrong while asking. Please try again.',
      };
    }

    setThinking(false);
    setMessages((m) => [...m, answer]);
    scrollToEnd();
  }

  function scrollToEnd() {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }

  const empty = messages.length === 0 && !thinking;
  const activeCount = items.filter((i) => !i.consumed).length;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ paddingTop: insets.top }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="sparkles" size={16} color={colors.textOnPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h3, { color: colors.text }]}>Annapurna AI</Text>
            <Text style={[typography.tiny, { color: colors.textSecondary }]}>
              {inventoryLoading
              ? 'Reading your inventory…'
              : `Reads your inventory · ${activeCount} ${activeCount === 1 ? 'item' : 'items'}`}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          padding: spacing['2xl'],
          gap: spacing.lg,
          flexGrow: 1,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {empty ? (
          <View style={{ flex: 1, justifyContent: 'center', gap: spacing.xl }}>
            <View style={{ alignItems: 'center', gap: spacing.md }}>
              <View
                style={{
                  width: 66,
                  height: 66,
                  borderRadius: radius['2xl'],
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="sparkles" size={29} color={colors.primary} />
              </View>
              <Text
                style={[typography.h2, { color: colors.text, textAlign: 'center', maxWidth: 300 }]}
              >
                Hi, I'm Annapurna AI
              </Text>
              <Text
                style={[
                  typography.body,
                  { color: colors.textSecondary, textAlign: 'center', maxWidth: 300, lineHeight: 21 },
                ]}
              >
                Ask me what to use first or what to cook. I answer from what is actually in your
                kitchen.
              </Text>
            </View>

            <View style={{ gap: spacing.sm }}>
              {SUGGESTED_PROMPTS.map((prompt) => (
                <Pressable
                  key={prompt}
                  onPress={() => send(prompt)}
                  // Answering from an inventory that has not loaded would
                  // tell someone their kitchen is empty when it is not.
                  disabled={inventoryLoading}
                  accessibilityRole="button"
                  accessibilityLabel={prompt}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                    borderRadius: radius.md,
                    paddingVertical: spacing.md,
                    paddingHorizontal: spacing.lg,
                    opacity: inventoryLoading ? 0.5 : pressed ? 0.8 : 1,
                  })}
                >
                  <Text style={[typography.body, { color: colors.text, flex: 1 }]}>{prompt}</Text>
                  <Ionicons name="arrow-forward" size={15} color={colors.textSecondary} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <>
            {messages.map((message) => (
              <ChatBubble key={message.id} role={message.role} text={message.text}>
                {message.reply?.recipes && message.reply.recipes.length > 0 && (
                  <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
                    {message.reply.recipes.map((match) => (
                      <RecipeCard
                        key={match.recipe.id}
                        match={match}
                        onPress={() => router.push(`/ai/recipe/${match.recipe.id}`)}
                      />
                    ))}
                  </View>
                )}

                {message.reply?.items && message.reply.items.length > 0 && !message.reply.recipes && (
                  <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                    {message.reply.items.slice(0, 4).map((item) => (
                      <FoodCard
                        key={item.id}
                        item={item}
                        onPress={() => router.push(`/food/${item.id}`)}
                      />
                    ))}
                  </View>
                )}
              </ChatBubble>
            ))}

            {thinking && <TypingIndicator />}
          </>
        )}
      </ScrollView>

      {/* Composer */}
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.card,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom, spacing.md),
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
          <View
            style={{
              flex: 1,
              minHeight: 46,
              maxHeight: 110,
              justifyContent: 'center',
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.background,
              paddingHorizontal: spacing.lg,
            }}
          >
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Ask about your food…"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Ask Annapurna AI"
              multiline
              onSubmitEditing={() => send(input)}
              style={{ fontSize: 15, color: colors.text, paddingVertical: 12, outlineStyle: 'none' } as never}
            />
          </View>

          <Pressable
            onPress={() => send(input)}
            disabled={!input.trim() || thinking}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={({ pressed }) => ({
              width: 46,
              height: 46,
              borderRadius: radius.lg,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: !input.trim() || thinking ? 0.45 : pressed ? 0.85 : 1,
            })}
          >
            <Ionicons name="arrow-up" size={20} color={colors.textOnPrimary} />
          </Pressable>
        </View>

        <Text style={[typography.tiny, { color: colors.textSecondary, textAlign: 'center' }]}>
          {ENV.DEMO_MODE
            ? 'Demo mode — answers are worked out on your device from your inventory, not by a language model.'
            : 'Check dates on the packaging yourself before eating anything past its date.'}
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

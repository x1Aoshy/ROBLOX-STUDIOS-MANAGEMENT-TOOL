'use client';

import React, { useState, useRef, useEffect } from 'react';

import { toast } from 'sonner';
import {
  Send, Smile, ImagePlus, Trash2, Hash, Inbox, MessageSquareDashed
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ChatMessage, UserProfile } from '@/lib/types';

const getInitials = (name: string) => {
  if (!name) return 'U';
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

const STATUS_META: { [key: string]: { dot: string; label: string } } = {
  online: { dot: 'bg-green-500', label: 'Online' },
  dnd: { dot: 'bg-red-500', label: 'Do not disturb' },
  snooze: { dot: 'bg-yellow-500', label: 'Away' },
  offline: { dot: 'bg-muted-foreground', label: 'Offline' },
};

const formatTime = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatFullDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString();
};

interface ChatSystemProps {
  currentUser: UserProfile;
  messages: ChatMessage[];
  users: UserProfile[];
  userStatuses: { [key: string]: string };
  typingUsers: { [key: string]: string };
  activeChat: string;
  unreadMessages: { [key: string]: boolean };
  handleSendMessage: (text: string, imageUrl: string | null) => Promise<ChatMessage | null>;
  handleDeleteMessage: (msgId: string | number) => Promise<void>;
  handleAddReaction: (
    msgId: number,
    emoji: string,
    currentReactions: Record<string, number> | null | undefined
  ) => Promise<void>;
  handleTyping: (text: string) => void;
  switchChat: (chatId: string) => void;
}

export function ChatSystem({
  currentUser,
  messages,
  users,
  userStatuses,
  typingUsers,
  activeChat,
  unreadMessages,
  handleSendMessage,
  handleDeleteMessage,
  handleAddReaction,
  handleTyping,
  switchChat
}: ChatSystemProps) {
  const [newMessageText, setNewMessageText] = useState('');
  const [reactionTargetId, setReactionTargetId] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const EMOJIS = ["👍", "🔥", "🚀", "❤️", "😂", "✨", "👀", "🙌", "✅", "🎉", "🤔", "💡", "🎮", "🔨", "💀", "😭", "🤡", "☠️"];

  const getSenderAvatar = (senderId: string) => {
    const u = users.find(x => x.id === senderId || x.auth_id === senderId);
    return u ? (u.avatarUrl || u.avatarurl) : null;
  };

  const getStatusKey = (user: UserProfile | undefined) => {
    const raw = (user ? userStatuses[user.id] : undefined) || (user?.auth_id ? userStatuses[user.auth_id] : undefined) || 'offline';
    return STATUS_META[raw] ? raw : 'offline';
  };

  const scrollToBottom = () => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, activeChat]);

  const onSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessageText.trim()) return;
    const text = newMessageText;
    setNewMessageText('');
    await handleSendMessage(text, null);
    scrollToBottom();
  };

  const onSendImage = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e: Event) => {
      const file = (e.target as HTMLInputElement).files![0];
      if (file) {
        if (file.size > 20 * 1024 * 1024) return toast.error("Maximum image size is 20MB.");
        const reader = new FileReader();
        reader.onloadstart = () => toast.loading("Uploading image...");
        reader.onloadend = async () => {
          const base64Url = reader.result as string;
          await handleSendMessage('', base64Url);
          toast.dismiss();
          toast.success("Image sent!");
          scrollToBottom();
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  const onPasteHandler = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onloadstart = () => toast.loading("Uploading pasted image...");
          reader.onloadend = async () => {
            const base64Url = reader.result as string;
            await handleSendMessage('', base64Url);
            toast.dismiss();
            toast.success("Pasted image sent!");
            scrollToBottom();
          };
          reader.readAsDataURL(file);
        }
        break;
      }
    }
  };

  // Group DM recipients by role
  const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
  const adminUsers = users.filter(u => u.role === 'Admin' && u.id !== currentUser.id);
  const testerUsers = users.filter(u => u.role === 'Tester' && u.id !== currentUser.id);
  const devUsers = users.filter(u => u.role !== 'Admin' && u.role !== 'Tester' && u.id !== currentUser.id && (isGekkoH || u.role !== 'Admin'));

  const activeChatUser = users.find(u => u.id === activeChat || u.auth_id === activeChat);
  const currentChatMessages = messages.filter(m => {
    if (activeChat === 'global') {
      return m.receiverId === 'global' || !m.receiverId;
    }
    return (m.senderId === currentUser.id && m.receiverId === activeChat) ||
           (m.senderId === activeChat && m.receiverId === currentUser.id);
  });

  const othersTypingList = Object.entries(typingUsers)
    .filter(([id]) => id !== currentUser.id)
    .map(([_, name]) => name);

  const totalUnread = Object.entries(unreadMessages).filter(([, v]) => v).length;
  const onlineCount = users.filter(u => getStatusKey(u) === 'online').length;
  const activeStatusKey = activeChatUser ? getStatusKey(activeChatUser) : 'offline';

  const renderUserItem = (user: UserProfile) => {
    const isActive = activeChat === user.id;
    const statusKey = getStatusKey(user);
    const hasUnread = !!unreadMessages[user.id];
    const avatar = user.avatarUrl || user.avatarurl;
    return (
      <button
        key={user.id}
        onClick={() => switchChat(user.id)}
        aria-current={isActive ? 'true' : undefined}
        aria-label={`Open conversation with ${user.username}`}
        title={`${user.username} — ${STATUS_META[statusKey].label}`}
        className={`group flex w-full items-center justify-center gap-2.5 rounded-md px-1.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:justify-start md:px-2 ${
          isActive ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
        }`}
      >
        <div className="relative shrink-0">
          <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded bg-muted text-[10px] font-bold text-foreground">
            {avatar ? (
              <img src={avatar} alt="" className="h-full w-full object-cover" />
            ) : (
              getInitials(user.username)
            )}
          </div>
          <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-background ${STATUS_META[statusKey].dot}`} aria-hidden="true" />
          {hasUnread && (
            <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-primary md:hidden" aria-hidden="true" />
          )}
        </div>
        <div className="hidden min-w-0 flex-1 md:block">
          <div className="flex items-center justify-between gap-2">
            <span className={`truncate text-[13px] ${isActive || hasUnread ? 'font-semibold text-foreground' : 'font-medium'}`}>{user.username}</span>
            {hasUnread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread messages" />}
          </div>
          <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground/70">{user.role}</p>
        </div>
      </button>
    );
  };

  const renderSection = (label: string, list: UserProfile[]) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-0.5">
        <p className="hidden px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70 md:block">{label}</p>
        <div className="mx-1.5 border-t border-border/40 md:hidden" role="separator" />
        {list.map(renderUserItem)}
      </div>
    );
  };

  const isGlobalActive = activeChat === 'global';

  return (
    <div className="flex h-[calc(100vh-80px)] md:h-[calc(100vh-96px)] overflow-hidden rounded-lg border border-border/60 bg-card shadow-sm">

      {/* Sidebar: conversation directory (always visible; icon rail on small screens) */}
      <aside className="flex w-16 shrink-0 flex-col border-r border-border/60 bg-background md:w-72" aria-label="Conversations">
        <div className="flex h-12 shrink-0 items-center justify-center gap-2 border-b border-border/60 px-2 md:justify-start md:px-4">
          <Inbox className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-muted-foreground md:block">Conversations</span>
          {totalUnread > 0 && (
            <span className="ml-auto hidden min-w-[18px] items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground md:inline-flex">
              {totalUnread}
            </span>
          )}
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto p-2">
          {/* Global channel */}
          <div className="space-y-0.5">
            <p className="hidden px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70 md:block">Channels</p>
            <button
              onClick={() => switchChat('global')}
              aria-current={isGlobalActive ? 'true' : undefined}
              aria-label="Open global chat channel"
              title="global-chat"
              className={`group flex w-full items-center justify-center gap-2.5 rounded-md px-1.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:justify-start md:px-2 ${
                isGlobalActive ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              }`}
            >
              <div className="relative shrink-0">
                <div className="flex h-8 w-8 items-center justify-center rounded bg-muted">
                  <Hash className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </div>
                {unreadMessages['global'] && (
                  <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-primary md:hidden" aria-hidden="true" />
                )}
              </div>
              <div className="hidden min-w-0 flex-1 md:block">
                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate text-[13px] ${isGlobalActive || unreadMessages['global'] ? 'font-semibold text-foreground' : 'font-medium'}`}>global-chat</span>
                  {unreadMessages['global'] && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread messages" />}
                </div>
                <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground/70">Team-wide</p>
              </div>
            </button>
          </div>

          {renderSection('Admins', adminUsers)}
          {renderSection('Developers', devUsers)}
          {renderSection('Testers', testerUsers)}
        </nav>
      </aside>

      {/* Main conversation panel */}
      <section className="flex min-w-0 flex-1 flex-col bg-card" aria-label="Active conversation">
        {/* Conversation header */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background px-4">
          {isGlobalActive ? (
            <>
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-muted">
                  <Hash className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[13px] font-semibold text-foreground">global-chat</p>
                  <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground/70">Team-wide channel</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
                <span>{onlineCount} online</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative shrink-0">
                  <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded bg-muted text-[10px] font-bold text-foreground">
                    {(activeChatUser?.avatarUrl || activeChatUser?.avatarurl) ? (
                      <img src={activeChatUser.avatarUrl || activeChatUser.avatarurl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      getInitials(activeChatUser?.username || 'User')
                    )}
                  </div>
                  <span className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-background ${STATUS_META[activeStatusKey].dot}`} aria-hidden="true" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[13px] font-semibold text-foreground">{activeChatUser?.username || 'Unknown user'}</p>
                  <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground/70">{activeChatUser?.role || 'Member'}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                <span className={`h-2 w-2 rounded-full ${STATUS_META[activeStatusKey].dot}`} aria-hidden="true" />
                <span>{STATUS_META[activeStatusKey].label}</span>
              </div>
            </>
          )}
        </div>

        {/* Message feed */}
        <div className="relative min-h-0 flex-1 overflow-y-auto bg-muted/10 px-2 py-3 md:px-4">
          {currentChatMessages.length === 0 ? (
            <div className="absolute inset-0 flex select-none flex-col items-center justify-center p-6 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg border border-border/60 bg-background">
                <MessageSquareDashed className="h-6 w-6 stroke-[1.2] text-muted-foreground" aria-hidden="true" />
              </div>
              <h4 className="text-sm font-semibold text-foreground">No messages here yet</h4>
              <p className="mt-1.5 max-w-[240px] text-xs leading-relaxed text-muted-foreground">
                Send a message or attach an image to kick off the conversation in this space.
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {currentChatMessages.map((msg, idx) => {
                const isMe = msg.senderId === currentUser.id;
                const isDeleted = msg.text === 'This message was deleted';
                const prev = idx > 0 ? currentChatMessages[idx - 1] : null;
                const closeInTime = (() => {
                  if (!prev) return false;
                  if (!prev.createdAt || !msg.createdAt) return true;
                  const a = new Date(prev.createdAt).getTime();
                  const b = new Date(msg.createdAt).getTime();
                  if (isNaN(a) || isNaN(b)) return true;
                  return b - a < 5 * 60 * 1000;
                })();
                const grouped = !!prev && prev.senderId === msg.senderId && closeInTime;
                const senderAvatar = getSenderAvatar(msg.senderId);
                const time = formatTime(msg.createdAt);

                return (
                  <div
                    key={msg.id}
                    className={`group/msg relative flex gap-3 rounded-md px-2 py-1 transition-colors hover:bg-accent/40 ${grouped ? '' : 'mt-3 first:mt-0'}`}
                  >
                    {grouped ? (
                      <div className="w-8 shrink-0 pt-0.5 text-right">
                        <span className="hidden text-[9px] tabular-nums text-muted-foreground/50 group-hover/msg:inline" title={formatFullDate(msg.createdAt)}>
                          {time}
                        </span>
                      </div>
                    ) : (
                      <div className="h-8 w-8 shrink-0 overflow-hidden rounded bg-muted text-foreground">
                        <div className="flex h-full w-full items-center justify-center text-[10px] font-bold">
                          {senderAvatar ? (
                            <img src={senderAvatar} alt="" className="h-full w-full object-cover" />
                          ) : (
                            getInitials(msg.senderName)
                          )}
                        </div>
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      {!grouped && (
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[13px] font-semibold text-foreground">
                            {isMe ? 'You' : msg.senderName}
                          </span>
                          <span className="text-[9px] uppercase tracking-wide text-muted-foreground/70">{msg.senderRole}</span>
                          {time && (
                            <span className="text-[10px] tabular-nums text-muted-foreground/60" title={formatFullDate(msg.createdAt)}>
                              {time}
                            </span>
                          )}
                        </div>
                      )}

                      {msg.imageUrl && (
                        <div className="mt-1 max-w-sm overflow-hidden rounded border border-border/60">
                          <img src={msg.imageUrl} alt="Uploaded attachment" className="max-h-60 w-full bg-black/10 object-contain" />
                        </div>
                      )}

                      {msg.text && (
                        <p className={`select-text break-words text-[13px] leading-relaxed ${isDeleted ? 'italic text-muted-foreground' : 'text-foreground'}`}>
                          {msg.text}
                        </p>
                      )}

                      {/* Reactions */}
                      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {Object.entries(msg.reactions).map(([emoji, count]) => (
                            <button
                              key={emoji}
                              onClick={() => handleAddReaction(msg.id, emoji, msg.reactions)}
                              aria-label={`React with ${emoji}, ${count} so far`}
                              className="flex select-none items-center gap-1 rounded-full border border-border bg-accent/50 px-1.5 py-0.5 text-[10px] text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            >
                              <span aria-hidden="true">{emoji}</span>
                              <span className="text-[9px] font-semibold">{count}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Emoji reaction picker */}
                      {reactionTargetId === msg.id && (
                        <div className="absolute left-10 top-7 z-20 flex max-w-[176px] flex-wrap gap-1 rounded-md border border-border bg-popover p-2 shadow-lg" role="menu" aria-label="Pick a reaction">
                          {EMOJIS.map(emoji => (
                            <button
                              key={emoji}
                              onClick={() => { handleAddReaction(msg.id, emoji, msg.reactions); setReactionTargetId(null); }}
                              aria-label={`React with ${emoji}`}
                              className="flex h-6 w-6 items-center justify-center rounded text-sm text-popover-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Hover actions */}
                    {!isDeleted && (
                      <div className="absolute -top-2.5 right-2 z-10 hidden items-center gap-0.5 rounded-md border border-border/60 bg-popover px-1 py-0.5 shadow-sm group-hover/msg:flex group-focus-within/msg:flex">
                        <button
                          onClick={() => setReactionTargetId(reactionTargetId === msg.id ? null : msg.id)}
                          aria-label="Add reaction"
                          title="Add reaction"
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        >
                          <Smile className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {isMe && (
                          <button
                            onClick={() => { if (confirm("Redact this message?")) handleDeleteMessage(msg.id); }}
                            aria-label="Delete message"
                            title="Delete message"
                            className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Composer */}
        <div className="shrink-0 border-t border-border/60 bg-background p-3">
          <div className="flex h-4 items-center px-1" aria-live="polite">
            {othersTypingList.length > 0 && (
              <span className="select-none animate-pulse text-[11px] italic tracking-tight text-muted-foreground">
                {othersTypingList.join(', ')} {othersTypingList.length === 1 ? 'is' : 'are'} typing...
              </span>
            )}
          </div>

          <form onSubmit={onSendSubmit} className="mt-1.5 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onSendImage}
              aria-label="Attach image"
              title="Attach image"
              className="h-9 w-9 shrink-0 rounded-md border-border/60 bg-transparent p-0 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Input
              type="text"
              value={newMessageText}
              onChange={(e) => { setNewMessageText(e.target.value); handleTyping(e.target.value); }}
              onPaste={onPasteHandler}
              aria-label="Message text"
              className="h-9 flex-1 rounded-md border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus-visible:ring-1 focus-visible:ring-ring"
              placeholder={`Message ${isGlobalActive ? '#global-chat' : (activeChatUser?.username || 'user')} — paste an image with Ctrl+V`}
            />
            <Button
              type="submit"
              aria-label="Send message"
              title="Send message"
              className="h-9 w-9 shrink-0 rounded-md bg-primary p-0 text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}

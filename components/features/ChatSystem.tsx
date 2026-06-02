import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { 
  Send, Smile, ImagePlus, Trash2, ShieldAlert, Users, Hash, 
  MessageSquare, Menu, ArrowLeft, Clock, Inbox, MessageSquareDashed
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const getInitials = (name: string) => {
  if (!name) return 'U';
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

interface ChatSystemProps {
  currentUser: any;
  messages: any[];
  users: any[];
  userStatuses: { [key: string]: string };
  typingUsers: { [key: string]: string };
  activeChat: string;
  unreadMessages: { [key: string]: boolean };
  handleSendMessage: (text: string, imageUrl: string | null) => Promise<any>;
  handleDeleteMessage: (msgId: string | number) => Promise<any>;
  handleAddReaction: (msgId: number, emoji: string, currentReactions: any) => Promise<any>;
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
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const getSenderAvatar = (senderId: string) => {
    const u = users.find(x => x.id === senderId || x.auth_id === senderId);
    return u ? (u.avatarUrl || u.avatarurl) : null;
  };
  const [reactionTargetId, setReactionTargetId] = useState<number | null>(null);
  const [mobileShowChannels, setMobileShowChannels] = useState(true);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const EMOJIS = ["👍", "🔥", "🚀", "❤️", "😂", "✨", "👀", "🙌", "✅", "🎉", "🤔", "💡", "🎮", "🔨", "💀", "😭", "🤡", "☠️"];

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
    input.onchange = (e: any) => {
      const file = e.target.files[0];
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

  return (
    <div className="h-[calc(100vh-140px)] md:h-[calc(100vh-160px)] flex bg-card border border-border rounded-md overflow-hidden relative">
      
      {/* 1. Sidebar Channels/Direct DMs */}
      <div className={`w-full md:w-64 border-r border-border flex flex-col bg-[#1c1917]/20 select-none ${mobileShowChannels ? 'block' : 'hidden md:flex'}`}>
        <div className="p-4 border-b border-border font-semibold flex items-center gap-2 text-foreground/90">
          <MessageSquare className="w-4 h-4 text-[#b8956a]" />
          <span>Comms Channels</span>
        </div>
        
        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {/* Global Channel */}
          <div className="space-y-1">
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider px-2">Main Space</p>
            <button 
              onClick={() => { switchChat('global'); setMobileShowChannels(false); }}
              className={`w-full flex items-center justify-between h-9 px-3 rounded text-sm transition-colors ${activeChat === 'global' ? 'bg-[#3a3530]/50 text-foreground font-medium' : 'text-muted-foreground hover:text-foreground/80 hover:bg-card/40'}`}
            >
              <div className="flex items-center gap-2 truncate">
                <Hash className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="truncate">global-chat</span>
              </div>
              {unreadMessages['global'] && (
                <span className="w-2 h-2 bg-[#b8956a] rounded-full shrink-0" />
              )}
            </button>
          </div>

          {/* DMs Section (Admins) */}
          {adminUsers.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider px-2">Admins</p>
              {adminUsers.map(user => {
                const status = userStatuses[user.id] || (user.auth_id ? userStatuses[user.auth_id] : undefined) || 'offline';
                const statusColor = 
                  status === 'online' ? 'bg-[#7a9e7e]' : 
                  status === 'dnd' ? 'bg-[#a05a50]' : 
                  status === 'snooze' ? 'bg-[#b8956a]' : 
                  'bg-zinc-500/40';
                return (
                  <button
                    key={user.id}
                    onClick={() => { switchChat(user.id); setMobileShowChannels(false); }}
                    className={`w-full flex items-center justify-between h-9 px-3 rounded text-sm transition-colors ${activeChat === user.id ? 'bg-[#3a3530]/50 text-foreground font-medium' : 'text-muted-foreground hover:text-foreground/80 hover:bg-card/40'}`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <div className="relative shrink-0">
                        <div className="w-5 h-5 rounded-full bg-[#3a3530] border border-border flex items-center justify-center text-[10px] font-bold overflow-hidden">
                          {(user.avatarUrl || user.avatarurl) ? (
                            <img src={user.avatarUrl || user.avatarurl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            getInitials(user.username)
                          )}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ring-1 ring-background ${statusColor}`} />
                      </div>
                      <span className="truncate">{user.username}</span>
                    </div>
                    {unreadMessages[user.id] && (
                      <span className="w-2 h-2 bg-[#b8956a] rounded-full shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* DMs Section (Devs) */}
          {devUsers.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider px-2">Developers</p>
              {devUsers.map(user => {
                const status = userStatuses[user.id] || (user.auth_id ? userStatuses[user.auth_id] : undefined) || 'offline';
                const statusColor = 
                  status === 'online' ? 'bg-[#7a9e7e]' : 
                  status === 'dnd' ? 'bg-[#a05a50]' : 
                  status === 'snooze' ? 'bg-[#b8956a]' : 
                  'bg-zinc-500/40';
                return (
                  <button
                    key={user.id}
                    onClick={() => { switchChat(user.id); setMobileShowChannels(false); }}
                    className={`w-full flex items-center justify-between h-9 px-3 rounded text-sm transition-colors ${activeChat === user.id ? 'bg-[#3a3530]/50 text-foreground font-medium' : 'text-muted-foreground hover:text-foreground/80 hover:bg-card/40'}`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <div className="relative shrink-0">
                        <div className="w-5 h-5 rounded-full bg-[#3a3530] border border-border flex items-center justify-center text-[10px] font-bold overflow-hidden">
                          {(user.avatarUrl || user.avatarurl) ? (
                            <img src={user.avatarUrl || user.avatarurl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            getInitials(user.username)
                          )}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ring-1 ring-background ${statusColor}`} />
                      </div>
                      <span className="truncate">{user.username} <span className="text-[9px] opacity-60">({user.role})</span></span>
                    </div>
                    {unreadMessages[user.id] && (
                      <span className="w-2 h-2 bg-[#b8956a] rounded-full shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* DMs Section (Testers) */}
          {testerUsers.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider px-2">QA / Testers</p>
              {testerUsers.map(user => {
                const status = userStatuses[user.id] || (user.auth_id ? userStatuses[user.auth_id] : undefined) || 'offline';
                const statusColor = 
                  status === 'online' ? 'bg-[#7a9e7e]' : 
                  status === 'dnd' ? 'bg-[#a05a50]' : 
                  status === 'snooze' ? 'bg-[#b8956a]' : 
                  'bg-zinc-500/40';
                return (
                  <button
                    key={user.id}
                    onClick={() => { switchChat(user.id); setMobileShowChannels(false); }}
                    className={`w-full flex items-center justify-between h-9 px-3 rounded text-sm transition-colors ${activeChat === user.id ? 'bg-[#3a3530]/50 text-foreground font-medium' : 'text-muted-foreground hover:text-foreground/80 hover:bg-card/40'}`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <div className="relative shrink-0">
                        <div className="w-5 h-5 rounded-full bg-[#3a3530] border border-border flex items-center justify-center text-[10px] font-bold overflow-hidden">
                          {(user.avatarUrl || user.avatarurl) ? (
                            <img src={user.avatarUrl || user.avatarurl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            getInitials(user.username)
                          )}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ring-1 ring-background ${statusColor}`} />
                      </div>
                      <span className="truncate">{user.username}</span>
                    </div>
                    {unreadMessages[user.id] && (
                      <span className="w-2 h-2 bg-[#b8956a] rounded-full shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 2. Chat Main Area */}
      <div className={`flex-1 flex flex-col h-full bg-card ${!mobileShowChannels ? 'flex' : 'hidden md:flex'}`}>
        {/* Header */}
        <div className="h-14 border-b border-border flex items-center justify-between px-4 shrink-0 bg-[#1c1917]/10">
          <div className="flex items-center gap-3 truncate">
            <button 
              onClick={() => setMobileShowChannels(true)}
              className="md:hidden p-1.5 text-muted-foreground hover:text-foreground hover:bg-card/65 rounded"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 truncate">
              {activeChat === 'global' ? (
                <>
                  <Hash className="w-4 h-4 text-[#b8956a]" />
                  <span className="font-bold text-sm tracking-tight text-foreground truncate">global-chat</span>
                </>
              ) : (
                <>
                  <div className="relative shrink-0">
                    <div className="w-6 h-6 rounded-full bg-[#3a3530] border border-border flex items-center justify-center text-[10px] font-bold text-foreground overflow-hidden">
                      {(activeChatUser?.avatarUrl || activeChatUser?.avatarurl) ? (
                        <img src={activeChatUser.avatarUrl || activeChatUser.avatarurl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(activeChatUser?.username || 'User')
                      )}
                    </div>
                    {(() => {
                      const activeStatus = userStatuses[activeChat] || (activeChatUser?.auth_id ? userStatuses[activeChatUser.auth_id] : undefined) || 'offline';
                      const statusColor = 
                        activeStatus === 'online' ? 'bg-[#7a9e7e]' : 
                        activeStatus === 'dnd' ? 'bg-[#a05a50]' : 
                        activeStatus === 'snooze' ? 'bg-[#b8956a]' : 
                        'bg-zinc-500/40';
                      return (
                        <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-background ${statusColor}`} />
                      );
                    })()}
                  </div>
                  <span className="font-bold text-sm text-foreground truncate">{activeChatUser?.username}</span>
                  <span className="text-[10px] text-muted-foreground">({activeChatUser?.role})</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Messages feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0 bg-[#1c1917]/5 relative">
          {currentChatMessages.length === 0 ? (
            <motion.div 
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 select-none"
            >
              <div className="relative mb-4 flex items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center relative z-10">
                  <MessageSquareDashed className="w-7 h-7 text-[#b8956a] stroke-[1.2]" />
                </div>
              </div>
              <h4 className="text-xs font-bold text-foreground">No messages here yet</h4>
              <p className="text-[10px] text-muted-foreground max-w-[240px] mt-1.5 leading-relaxed">
                Send a message or attach an image to kick off the conversation in this space!
              </p>
            </motion.div>
          ) : (
            currentChatMessages.map(msg => {
              const isMe = msg.senderId === currentUser.id;
              const isDeleted = msg.text === 'This message was deleted';
              return (
                <div key={msg.id} className={`flex items-start gap-3 group/msg ${isMe ? 'flex-row-reverse' : ''}`}>
                  {(() => {
                    const senderAvatar = getSenderAvatar(msg.senderId);
                    return (
                      <div className="w-7 h-7 rounded-full bg-[#3a3530] border border-border flex items-center justify-center text-[10px] font-bold shrink-0 text-foreground overflow-hidden">
                        {senderAvatar ? (
                          <img src={senderAvatar} alt="" className="w-full h-full object-cover" />
                        ) : (
                          getInitials(msg.senderName)
                        )}
                      </div>
                    );
                  })()}
                  <div className="max-w-[70%] space-y-1 relative">
                    <div className={`flex items-center gap-1.5 text-[9px] text-muted-foreground ${isMe ? 'flex-row-reverse' : ''}`}>
                      <span className="font-bold truncate max-w-[100px]">{msg.senderName}</span>
                      <span className="opacity-80">({msg.senderRole})</span>
                    </div>

                    <div className={`p-3 rounded-md text-xs relative border leading-relaxed ${
                      isDeleted ? 'bg-card text-muted-foreground italic border-border/40' :
                      isMe ? 'bg-primary/95 text-primary-foreground border-primary' : 'bg-card text-foreground border-border'
                    }`}>
                      {msg.imageUrl && (
                        <div className="mb-2 max-w-full overflow-hidden rounded">
                          <img src={msg.imageUrl} alt="Uploaded attachment" className="max-h-60 object-contain w-full bg-black/10" />
                        </div>
                      )}
                      <p className="break-words select-text">{msg.text}</p>
                      
                      {/* Message actions (Reaction & Redaction) */}
                      {!isDeleted && (
                        <div className={`absolute top-0.5 hidden group-hover/msg:flex gap-1.5 bg-card border border-border px-1.5 py-0.5 rounded shadow z-10 ${isMe ? 'right-full mr-2' : 'left-full ml-2'}`}>
                          <button 
                            onClick={() => setReactionTargetId(reactionTargetId === msg.id ? null : msg.id)}
                            className="text-muted-foreground hover:text-foreground text-[10px] p-0.5 focus:outline-none"
                            title="Add reaction"
                          >
                            <Smile className="w-3.5 h-3.5" />
                          </button>
                          {isMe && (
                            <button 
                              onClick={() => { if(confirm("Redact this message?")) handleDeleteMessage(msg.id); }}
                              className="text-muted-foreground hover:text-[#a05a50] text-[10px] p-0.5 focus:outline-none"
                              title="Delete message"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Reactions Drawer */}
                      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                        <div className={`flex flex-wrap gap-1 mt-1.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
                          {Object.entries(msg.reactions).map(([emoji, count]: any) => (
                            <button
                              key={emoji}
                              onClick={() => handleAddReaction(msg.id, emoji, msg.reactions)}
                              className="bg-[#3a3530]/40 border border-border/60 hover:bg-[#3a3530]/80 rounded-full px-1.5 py-0.5 text-[10px] flex items-center gap-1 select-none"
                            >
                              <span>{emoji}</span>
                              <span className="text-[9px] text-muted-foreground font-semibold">{count}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Emoji reaction picker popup */}
                      <AnimatePresence>
                        {reactionTargetId === msg.id && (
                          <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className={`absolute bg-[#24211e] border border-border p-2 rounded shadow-lg z-20 flex flex-wrap gap-1 max-w-[160px] top-6 ${isMe ? 'right-0' : 'left-0'}`}
                          >
                            {EMOJIS.map(emoji => (
                              <button
                                key={emoji}
                                onClick={() => handleAddReaction(msg.id, emoji, msg.reactions)}
                                className="w-6 h-6 hover:bg-[#3a3530] flex items-center justify-center text-sm rounded transition-colors"
                              >
                                {emoji}
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Footer typing indicators & input */}
        <div className="p-4 border-t border-border shrink-0 bg-[#1c1917]/10 flex flex-col gap-2">
          {/* Typing Indicator */}
          <div className="h-4 flex items-center px-1">
            {othersTypingList.length > 0 && (
              <span className="text-[10px] text-muted-foreground italic tracking-tight animate-pulse select-none">
                {othersTypingList.join(', ')} {othersTypingList.length === 1 ? 'is' : 'are'} typing...
              </span>
            )}
          </div>

          <form onSubmit={onSendSubmit} className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onSendImage}
              className="shrink-0 border-border/80 bg-card hover:bg-muted/70 active:scale-95 transition-all duration-200 h-10 w-10 p-0 rounded-md shadow-sm"
              title="Attach Image"
            >
              <ImagePlus className="w-4 h-4 text-muted-foreground hover:text-foreground" />
            </Button>
            <Input
              type="text"
              required
              value={newMessageText}
              onChange={(e) => { setNewMessageText(e.target.value); handleTyping(e.target.value); }}
              onPaste={onPasteHandler}
              className="flex-1 bg-background border-border text-foreground h-10 rounded-md text-xs placeholder:text-muted-foreground/60 focus-visible:ring-1 focus-visible:ring-[#b8956a]"
              placeholder={`Send message to ${activeChat === 'global' ? 'global-chat' : 'user'} (Ctrl+V paste image allowed)`}
            />
            <Button
              type="submit"
              className="shrink-0 bg-primary text-primary-foreground hover:bg-primary/95 active:scale-95 transition-all duration-200 h-10 px-4 rounded-md font-semibold shadow-md shadow-primary/10"
            >
              <Send className="w-4 h-4 shrink-0" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

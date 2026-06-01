export interface CommentObj {
  user: string;
  role: string;
  text: string;
  date: string;
}

export const parseComments = (commentStr: string | null | undefined): CommentObj[] => {
  if (!commentStr) return [];
  const trimmed = commentStr.trim();
  if (trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed);
    } catch (e) {
      // fallback
    }
  }
  return [{ user: 'Admin', role: 'Developer', text: commentStr, date: new Date().toISOString() }];
};

export const appendComment = (
  existingCommentStr: string | null | undefined,
  text: string,
  username: string,
  role: string
): string => {
  const comments = parseComments(existingCommentStr);
  comments.push({
    user: username,
    role: role,
    text: text.trim(),
    date: new Date().toISOString()
  });
  return JSON.stringify(comments);
};

export interface BugReactions {
  yes: string[];
  deny: string[];
}

export const getBugReactions = (adminComment: string | null | undefined): BugReactions => {
  const list = parseComments(adminComment);
  const reactionLog = list.find((c: any) => c.user === 'Reactions' && c.role === 'System');
  if (reactionLog) {
    try {
      return JSON.parse(reactionLog.text);
    } catch (e) {}
  }
  return { yes: [], deny: [] };
};

export const saveBugReaction = (
  adminComment: string | null | undefined,
  username: string,
  type: 'yes' | 'deny'
): string => {
  const list = parseComments(adminComment);
  const reactionIndex = list.findIndex((c: any) => c.user === 'Reactions' && c.role === 'System');
  
  let reactions: BugReactions = { yes: [], deny: [] };
  if (reactionIndex > -1) {
    try {
      reactions = JSON.parse(list[reactionIndex].text);
    } catch (e) {}
  }
  
  // Toggle reaction: remove if already present, otherwise add and remove from other type
  const alreadyHas = reactions[type].includes(username);
  reactions.yes = reactions.yes.filter(u => u !== username);
  reactions.deny = reactions.deny.filter(u => u !== username);
  
  if (!alreadyHas) {
    reactions[type].push(username);
  }
  
  const updatedLog = {
    user: 'Reactions',
    role: 'System',
    text: JSON.stringify(reactions),
    date: new Date().toISOString()
  };
  
  if (reactionIndex > -1) {
    list[reactionIndex] = updatedLog;
  } else {
    list.push(updatedLog);
  }
  
  return JSON.stringify(list);
};

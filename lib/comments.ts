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

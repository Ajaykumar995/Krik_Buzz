const Match = require('../models/Match');
const ChatMessage = require('../models/ChatMessage');
const geminiService = require('../services/geminiService');
const { broadcastChatMessage } = require('../sockets/socketHandler');

async function postChatMessage(req, res) {
  try {
    const { id } = req.params;
    const { text } = req.body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Message text is required' });
    }

    const trimmed = text.trim();
    if (trimmed.length > 500) {
      return res.status(400).json({ error: 'Message cannot exceed 500 characters' });
    }

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const modResult = await geminiService.moderateChatMessage(trimmed);
    if (modResult.serviceUnavailable) {
      return res.status(503).json({
        error: modResult.reason || 'Chat moderation service unavailable. Message not sent.',
      });
    }
    if (!modResult.allowed) {
      return res.status(422).json({
        error: modResult.reason || 'Message rejected by moderation',
      });
    }

    const saved = await ChatMessage.create({
      matchId: id,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      text: trimmed,
    });

    const plainMessage = {
      _id: saved._id.toString(),
      matchId: saved.matchId,
      userId: saved.userId.toString(),
      userName: saved.userName,
      userRole: saved.userRole,
      text: saved.text,
      createdAt: saved.createdAt,
    };

    broadcastChatMessage(id, plainMessage);

    return res.status(201).json({ message: plainMessage });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to send chat message' });
  }
}

async function getChatMessages(req, res) {
  try {
    const { id } = req.params;
    const messages = await ChatMessage.find({ matchId: id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({ messages: messages.reverse() });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch chat messages' });
  }
}

module.exports = {
  postChatMessage,
  getChatMessages,
};

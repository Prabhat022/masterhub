const express = require('express');
const { parseId } = require('../../utils/validate');
const notifications = require('./notifications.service');

const router = express.Router();

/** GET /notifications?unread=true -> { unreadCount, items } for the signed-in user. */
router.get('/', async (req, res) => {
  res.json(
    await notifications.listForUser(req.user.id, { unreadOnly: req.query.unread === 'true' }),
  );
});

router.patch('/read-all', async (req, res) => {
  res.json(await notifications.markAllRead(req.user.id));
});

router.patch('/:id/read', async (req, res) => {
  await notifications.markRead(req.user.id, parseId(req.params.id));
  res.status(204).end();
});

module.exports = router;

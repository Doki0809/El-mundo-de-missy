'use strict';

const axios = require('axios');

class SlackService {
  async escalate(dealerName, userMessage, botResponse, dashboardLink = null) {
    const webhookUrl = process.env.SLACK_WEBHOOK_URL;
    if (!webhookUrl) {
      console.warn('[slackService] SLACK_WEBHOOK_URL not set, skipping escalation');
      return;
    }

    const blocks = [
      {
        type: 'header',
        text: { type: 'plain_text', text: '🔴 Escalación Bot Carbot' },
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Dealer:*\n${dealerName}` },
          { type: 'mrkdwn', text: `*Hora:*\n${new Date().toLocaleString('es-MX')}` },
        ],
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `*Pregunta del dealer:*\n\`${userMessage}\`` },
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `*Missy respondió:*\n${botResponse}` },
      },
    ];

    if (dashboardLink) {
      blocks.push({
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Ver en Dashboard' },
            url: dashboardLink,
          },
        ],
      });
    }

    try {
      await axios.post(webhookUrl, { text: '🔴 Nueva escalación Carbot', blocks });
    } catch (err) {
      console.error('[slackService] Failed to send escalation:', err.message);
    }
  }
}

module.exports = new SlackService();

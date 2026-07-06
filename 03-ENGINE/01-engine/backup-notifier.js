/**
 * Backup Notifier — Integrated with Telegram Bot
 *
 * Sends daily backup notifications via Telegram.
 * Allows user to restore from backup via bot menu.
 */

import { getBackupStatus, listBackups, restoreFromBackup as restoreBackup } from './data-service.js';
import { logAccess } from './audit.js';

export async function sendDailyBackupNotification(bot, chatId) {
  try {
    const status = await getBackupStatus();

    const message = `
📦 **Daily Backup Complete**

✅ Last Backup: ${status.lastBackup || 'None yet'}
📊 Files: ${status.fileCount}
💾 Size: ${status.formattedSize}

**Available actions:**
/backup status — Show backup status
/backup restore — Restore from previous backup

All your data is safe! 🔒
    `.trim();

    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });

    logAccess('sendDailyBackupNotification', 'telegram', 'bot', 'success');
    return { success: true };
  } catch (e) {
    console.error('❌ Could not send backup notification:', e.message);
    logAccess('sendDailyBackupNotification', 'telegram', 'bot', 'error');
    return { success: false, error: e.message };
  }
}

export async function showBackupMenu(bot, chatId) {
  try {
    const status = await getBackupStatus();

    const keyboard = {
      reply_markup: {
        inline_keyboard: [
          [{ text: '📊 Status', callback_data: 'backup:status' }],
          [{ text: '🔙 Restore', callback_data: 'backup:restore' }],
          [{ text: '📥 Download', callback_data: 'backup:download' }],
        ],
      },
    };

    const message = `
📦 **Backup Manager**

**Current Status:**
✅ Last: ${status.lastBackup || 'None'}
📊 Files: ${status.fileCount}
💾 Size: ${status.formattedSize}

What would you like to do?
    `.trim();

    await bot.sendMessage(chatId, message, keyboard);
    logAccess('showBackupMenu', 'backup', 'user', 'success');
  } catch (e) {
    console.error('❌ Could not show backup menu:', e.message);
  }
}

export async function handleBackupRestore(bot, chatId) {
  try {
    const backups = await listBackups(10);

    if (backups.length === 0) {
      await bot.sendMessage(chatId, '❌ No backups available');
      return;
    }

    const keyboard = {
      reply_markup: {
        inline_keyboard: backups.map(b => [
          {
            text: `${b.date} (${b.fileCount} files)`,
            callback_data: `restore:${b.date}`,
          },
        ]),
      },
    };

    await bot.sendMessage(chatId, '🔙 Choose a backup to restore:', keyboard);
    logAccess('handleBackupRestore', 'backup', 'user', 'success');
  } catch (e) {
    console.error('❌ Could not show restore options:', e.message);
  }
}

export async function performRestore(bot, chatId, backupDate) {
  try {
    await bot.sendMessage(
      chatId,
      `⏳ Restoring from ${backupDate}...\n\nThis may take a moment.`
    );

    const result = await restoreBackup(backupDate);

    if (result.success) {
      await bot.sendMessage(
        chatId,
        `✅ **Restore complete!**\n\nRestored from: ${backupDate}\n\n🔄 Please restart the bot to load the restored data.`
      );
      logAccess('performRestore', backupDate, 'user', 'success');
    } else {
      await bot.sendMessage(
        chatId,
        `❌ Restore failed: ${result.error || 'Unknown error'}`
      );
      logAccess('performRestore', backupDate, 'user', 'error');
    }
  } catch (e) {
    console.error('❌ Restore failed:', e.message);
    await bot.sendMessage(chatId, `❌ Restore failed: ${e.message}`);
    logAccess('performRestore', backupDate, 'user', 'error');
  }
}

export default {
  sendDailyBackupNotification,
  showBackupMenu,
  handleBackupRestore,
  performRestore,
};

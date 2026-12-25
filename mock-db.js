function createInMemoryDb() {
  const users = [];
  const sessions = new Map();
  const trades = [];
  const tradeImages = [];
  const tradeVoiceNotes = [];
  const mt5Connections = [];
  const brokerConnections = [];
  const brokerSyncLogs = [];
  const tradingAccounts = [];
  const importBatches = [];
  let nextUserId = 1;
  let nextTradeId = 1;
  let nextImageId = 1;
  let nextVoiceId = 1;
  let nextMt5Id = 1;
  let nextBrokerConnId = 1;
  let nextSyncLogId = 1;
  let nextAccountId = 1;
  let nextBatchId = 1;

  const norm = (sql) => sql.replace(/\s+/g, ' ').trim();

  async function execute(rawSql, params = []) {
    const sql = norm(rawSql);

    // Sessions
    if (sql.startsWith('INSERT INTO tj_sessions')) {
      const [tokenHash, userId, expiresAt] = params;
      sessions.set(tokenHash, {
        token_hash: tokenHash,
        user_id: Number(userId),
        expires_at: expiresAt instanceof Date ? expiresAt : new Date(expiresAt),
        created_at: new Date(),
      });
      return [{ affectedRows: 1 }];
    }

    if (sql.startsWith('DELETE FROM tj_sessions WHERE token_hash = ?')) {
      const existed = sessions.delete(params[0]);
      return [{ affectedRows: existed ? 1 : 0 }];
    }

    if (sql.includes('FROM tj_sessions s JOIN tj_users u')) {
      const session = sessions.get(params[0]);
      if (!session || session.expires_at.getTime() <= Date.now()) return [[]];
      const user = users.find((u) => u.id === session.user_id);
      if (!user) return [[]];
      return [[{
        id: user.id,
        email: user.email,
        name: user.name,
        avatar_url: user.avatar_url,
        referral_code: user.referral_code,
        reminder_enabled: user.reminder_enabled,
        reminder_hour: user.reminder_hour,
        reminder_weekly_day: user.reminder_weekly_day,
        starting_balance: user.starting_balance ?? null,
        preferred_timezone: user.preferred_timezone ?? null,
        created_at: user.created_at,
      }]];
    }

    // Users
    if (sql.startsWith('INSERT INTO tj_users (email, name, password_hash, referred_by)')) {
      const [email, name, passwordHash, referredBy] = params;
      if (users.some((u) => u.email === email)) {
        const err = new Error('Duplicate email');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const user = {
        id: nextUserId++,
        email,
        name,
        password_hash: passwordHash,
        google_sub: null,
        avatar_url: null,
        referral_code: null,
        referred_by: referredBy ?? null,
        reminder_enabled: 1,
        reminder_hour: 18,
        reminder_weekly_day: 0,
        starting_balance: null,
        preferred_timezone: null,
        created_at: new Date(),
      };
      users.push(user);
      return [{ insertId: user.id, affectedRows: 1 }];
    }

    if (sql.startsWith('INSERT INTO tj_users (email, name, google_sub, avatar_url)')) {
      const [email, name, googleSub, avatarUrl] = params;
      if (users.some((u) => u.email === email || (googleSub && u.google_sub === googleSub))) {
        const err = new Error('Duplicate user');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const user = {
        id: nextUserId++,
        email,
        name,
        password_hash: null,
        google_sub: googleSub,
        avatar_url: avatarUrl ?? null,
        referral_code: null,
        referred_by: null,
        reminder_enabled: 1,
        reminder_hour: 18,
        reminder_weekly_day: 0,
        starting_balance: null,
        preferred_timezone: null,
        created_at: new Date(),
      };
      users.push(user);
      return [{ insertId: user.id, affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_users SET referral_code = ? WHERE id = ?') {
      const user = users.find((u) => u.id === Number(params[1]));
      if (user) user.referral_code = params[0];
      return [{ affectedRows: user ? 1 : 0 }];
    }

    if (sql === 'UPDATE tj_users SET name = ?, reminder_enabled = ?, reminder_hour = ?, reminder_weekly_day = ?, starting_balance = ?, preferred_timezone = ? WHERE id = ?') {
      const [name, reminderEnabled, reminderHour, weeklyDay, startingBalance, preferredTimezone, id] = params;
      const user = users.find((u) => u.id === Number(id));
      if (user) {
        user.name = name;
        user.reminder_enabled = reminderEnabled;
        user.reminder_hour = reminderHour;
        user.reminder_weekly_day = weeklyDay;
        user.starting_balance = startingBalance === null || startingBalance === undefined ? null : Number(startingBalance);
        user.preferred_timezone = preferredTimezone || null;
      }
      return [{ affectedRows: user ? 1 : 0 }];
    }

    if (sql === 'UPDATE tj_users SET password_hash = ? WHERE id = ?') {
      const user = users.find((u) => u.id === Number(params[1]));
      if (user) user.password_hash = params[0];
      return [{ affectedRows: user ? 1 : 0 }];
    }

    if (sql === 'UPDATE tj_users SET google_sub = ?, name = ?, avatar_url = ? WHERE id = ?') {
      const [googleSub, name, avatarUrl, id] = params;
      const user = users.find((u) => u.id === Number(id));
      if (user) {
        user.google_sub = googleSub;
        user.name = name;
        user.avatar_url = avatarUrl;
      }
      return [{ affectedRows: user ? 1 : 0 }];
    }

    if (sql === 'SELECT id FROM tj_users WHERE referral_code = ? LIMIT 1') {
      const user = users.find((u) => u.referral_code === params[0]);
      return [user ? [{ id: user.id }] : []];
    }

    if (sql === 'SELECT id, password_hash FROM tj_users WHERE email = ? LIMIT 1') {
      const user = users.find((u) => u.email === params[0]);
      return [user ? [{ id: user.id, password_hash: user.password_hash }] : []];
    }

    if (sql === 'SELECT password_hash FROM tj_users WHERE id = ? LIMIT 1') {
      const user = users.find((u) => u.id === Number(params[0]));
      return [user ? [{ password_hash: user.password_hash }] : []];
    }

    if (sql === 'SELECT id FROM tj_users WHERE google_sub = ? OR email = ? LIMIT 1') {
      const user = users.find((u) => u.google_sub === params[0] || u.email === params[1]);
      return [user ? [{ id: user.id }] : []];
    }

    if (sql === 'SELECT id, name, email, created_at FROM tj_users WHERE referred_by = ? ORDER BY created_at DESC') {
      const rows = users
        .filter((u) => u.referred_by === Number(params[0]))
        .sort((a, b) => b.created_at - a.created_at)
        .map((u) => ({ id: u.id, name: u.name, email: u.email, created_at: u.created_at }));
      return [rows];
    }

    // Trading Accounts
    if (sql === 'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE user_id = ? ORDER BY created_at ASC, id ASC') {
      const userId = Number(params[0]);
      const rows = tradingAccounts
        .filter((a) => a.user_id === userId)
        .sort((a, b) => a.created_at - b.created_at || a.id - b.id)
        .map((a) => ({ ...a }));
      return [rows];
    }

    if (sql === 'SELECT id, user_id, name, broker_key, broker_name, platform, account_number, account_type, currency, starting_balance, created_at, updated_at FROM tj_trading_accounts WHERE id = ? AND user_id = ? LIMIT 1') {
      const acct = tradingAccounts.find((a) => a.id === Number(params[0]) && a.user_id === Number(params[1]));
      return [acct ? [{ ...acct }] : []];
    }

    if (sql.startsWith('INSERT INTO tj_trading_accounts')) {
      const [userId, name, brokerKey, brokerName, platform, accountNumber, accountType, currency, startingBalance] = params;
      const acct = {
        id: nextAccountId++,
        user_id: Number(userId),
        name: String(name || '').trim(),
        broker_key: String(brokerKey || 'generic'),
        broker_name: String(brokerName || 'Custom Broker'),
        platform: platform ?? null,
        account_number: accountNumber ?? null,
        account_type: accountType || 'live',
        currency: String(currency || 'USD').toUpperCase(),
        starting_balance: startingBalance === null || startingBalance === undefined ? null : Number(startingBalance),
        created_at: new Date(),
        updated_at: new Date(),
      };
      tradingAccounts.push(acct);
      return [{ insertId: acct.id, affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_trading_accounts SET name = ?, broker_key = ?, broker_name = ?, platform = ?, account_number = ?, account_type = ?, currency = ?, starting_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?') {
      const [name, brokerKey, brokerName, platform, accountNumber, accountType, currency, startingBalance, id, userId] = params;
      const acct = tradingAccounts.find((a) => a.id === Number(id) && a.user_id === Number(userId));
      if (!acct) return [{ affectedRows: 0 }];
      Object.assign(acct, {
        name,
        broker_key: brokerKey,
        broker_name: brokerName,
        platform: platform ?? null,
        account_number: accountNumber ?? null,
        account_type: accountType || 'live',
        currency: String(currency || 'USD').toUpperCase(),
        starting_balance: startingBalance === null || startingBalance === undefined ? null : Number(startingBalance),
        updated_at: new Date(),
      });
      return [{ affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_trades SET account_id = NULL WHERE account_id = ? AND user_id = ?') {
      const accountId = Number(params[0]);
      const userId = Number(params[1]);
      let count = 0;
      for (const t of trades) {
        if (t.user_id === userId && t.account_id === accountId) {
          t.account_id = null;
          count += 1;
        }
      }
      return [{ affectedRows: count }];
    }

    if (sql === 'DELETE FROM tj_trading_accounts WHERE id = ? AND user_id = ?') {
      const idx = tradingAccounts.findIndex((a) => a.id === Number(params[0]) && a.user_id === Number(params[1]));
      if (idx < 0) return [{ affectedRows: 0 }];
      tradingAccounts.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    // Import Batches
    if (sql.startsWith('INSERT INTO tj_import_batches')) {
      const [
        userId, accountId, accountLabel, accountCurrency, fileName, brokerKey, brokerName,
        status, totalRawRows, reconstructedCount, importedCount, updatedCount, skippedCount, rejectedCount, flaggedCount,
        columnMappingJson, summaryJson,
      ] = params;
      const batch = {
        id: nextBatchId++,
        user_id: Number(userId),
        account_id: accountId === null || accountId === undefined ? null : Number(accountId),
        account_label: String(accountLabel || ''),
        account_currency: String(accountCurrency || 'USD'),
        file_name: String(fileName || 'import.csv'),
        broker_key: String(brokerKey || 'generic'),
        broker_name: String(brokerName || 'Tradevera CSV'),
        status: String(status || 'completed'),
        total_raw_rows: Number(totalRawRows || 0),
        reconstructed_count: Number(reconstructedCount || 0),
        imported_count: Number(importedCount || 0),
        updated_count: Number(updatedCount || 0),
        skipped_count: Number(skippedCount || 0),
        rejected_count: Number(rejectedCount || 0),
        flagged_count: Number(flaggedCount || 0),
        column_mapping_json: columnMappingJson ?? null,
        summary_json: summaryJson ?? null,
        created_at: new Date(),
      };
      importBatches.push(batch);
      return [{ insertId: batch.id, affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_import_batches SET status = ?, imported_count = ?, updated_count = ?, skipped_count = ?, rejected_count = ?, flagged_count = ?, summary_json = ? WHERE id = ? AND user_id = ?') {
      const [status, importedCount, updatedCount, skippedCount, rejectedCount, flaggedCount, summaryJson, id, userId] = params;
      const batch = importBatches.find((b) => b.id === Number(id) && b.user_id === Number(userId));
      if (!batch) return [{ affectedRows: 0 }];
      batch.status = String(status || batch.status);
      batch.imported_count = Number(importedCount || 0);
      batch.updated_count = Number(updatedCount || 0);
      batch.skipped_count = Number(skippedCount || 0);
      batch.rejected_count = Number(rejectedCount || 0);
      batch.flagged_count = Number(flaggedCount || 0);
      batch.summary_json = summaryJson ?? null;
      return [{ affectedRows: 1 }];
    }

    if (sql === 'SELECT id, account_id, account_label, account_currency, file_name, broker_key, broker_name, status, total_raw_rows, reconstructed_count, imported_count, updated_count, skipped_count, rejected_count, flagged_count, column_mapping_json, summary_json, created_at FROM tj_import_batches WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50') {
      const userId = Number(params[0]);
      const rows = importBatches
        .filter((b) => b.user_id === userId)
        .sort((a, b) => b.created_at - a.created_at || b.id - a.id)
        .slice(0, 50)
        .map((b) => ({ ...b }));
      return [rows];
    }

    if (sql === 'SELECT id, account_id, account_label, account_currency, file_name, broker_key, broker_name, status, total_raw_rows, reconstructed_count, imported_count, updated_count, skipped_count, rejected_count, flagged_count, column_mapping_json, summary_json, created_at FROM tj_import_batches WHERE id = ? AND user_id = ? LIMIT 1') {
      const batch = importBatches.find((b) => b.id === Number(params[0]) && b.user_id === Number(params[1]));
      return [batch ? [{ ...batch }] : []];
    }

    if (sql === 'DELETE FROM tj_trades WHERE import_batch_id = ? AND user_id = ?') {
      const batchId = Number(params[0]);
      const userId = Number(params[1]);
      let removed = 0;
      for (let i = trades.length - 1; i >= 0; i -= 1) {
        if (trades[i].import_batch_id === batchId && trades[i].user_id === userId) {
          trades.splice(i, 1);
          removed += 1;
        }
      }
      return [{ affectedRows: removed }];
    }

    if (sql === 'DELETE FROM tj_import_batches WHERE id = ? AND user_id = ?') {
      const idx = importBatches.findIndex((b) => b.id === Number(params[0]) && b.user_id === Number(params[1]));
      if (idx < 0) return [{ affectedRows: 0 }];
      importBatches.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    // Reminders
    if (sql.includes('AS missing_after_image FROM tj_trades t')) {
      const userId = Number(params[1]);
      const afterTradeIds = new Set(
        tradeImages
          .filter((img) => img.user_id === Number(params[0]) && img.stage === 'after')
          .map((img) => img.trade_id),
      );
      const rows = trades
        .filter((t) => t.user_id === userId && t.realized_r === null)
        .sort((a, b) => a.trade_date.localeCompare(b.trade_date) || a.id - b.id)
        .map((t) => ({
          id: t.id,
          pair: t.pair,
          trade_date: t.trade_date,
          trade_time: t.trade_time,
          missing_after_image: afterTradeIds.has(t.id) ? 0 : 1,
        }));
      return [rows];
    }

    if (sql.includes('SELECT COUNT(*) AS total FROM tj_trades t')) {
      const userId = Number(params[1]);
      const afterTradeIds = new Set(
        tradeImages
          .filter((img) => img.user_id === Number(params[0]) && img.stage === 'after')
          .map((img) => img.trade_id),
      );
      const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const total = trades.filter(
        (t) => t.user_id === userId && !afterTradeIds.has(t.id) && t.trade_date >= cutoff,
      ).length;
      return [[{ total }]];
    }

    // Trade images
    if (sql === 'SELECT mime_type, image_data FROM tj_trade_images WHERE trade_id = ? AND user_id = ? AND stage = ? LIMIT 1') {
      const [tradeId, userId, stage] = params;
      const img = tradeImages.find(
        (i) => i.trade_id === Number(tradeId) && i.user_id === Number(userId) && i.stage === stage,
      );
      return [img ? [{ mime_type: img.mime_type, image_data: img.image_data }] : []];
    }

    if (sql.startsWith('UPDATE tj_trade_images SET mime_type = ?')) {
      const [mimeType, fileName, imageData, tradeId, userId, stage] = params;
      const img = tradeImages.find(
        (i) => i.trade_id === Number(tradeId) && i.user_id === Number(userId) && i.stage === stage,
      );
      if (!img) return [{ affectedRows: 0 }];
      img.mime_type = mimeType;
      img.file_name = fileName;
      img.image_data = imageData;
      img.created_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql.startsWith('INSERT INTO tj_trade_images')) {
      const [tradeId, userId, stage, mimeType, fileName, imageData] = params;
      if (tradeImages.some((i) => i.trade_id === Number(tradeId) && i.stage === stage)) {
        const err = new Error('Duplicate image');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const img = {
        id: nextImageId++,
        trade_id: Number(tradeId),
        user_id: Number(userId),
        stage,
        mime_type: mimeType,
        file_name: fileName,
        image_data: imageData,
        created_at: new Date(),
      };
      tradeImages.push(img);
      return [{ insertId: img.id, affectedRows: 1 }];
    }

    if (sql === 'DELETE FROM tj_trade_images WHERE trade_id = ? AND user_id = ? AND stage = ?') {
      const [tradeId, userId, stage] = params;
      const beforeLen = tradeImages.length;
      for (let i = tradeImages.length - 1; i >= 0; i -= 1) {
        const img = tradeImages[i];
        if (img.trade_id === Number(tradeId) && img.user_id === Number(userId) && img.stage === stage) {
          tradeImages.splice(i, 1);
        }
      }
      return [{ affectedRows: beforeLen - tradeImages.length }];
    }

    if (sql === 'SELECT trade_id, stage FROM tj_trade_images WHERE user_id = ?') {
      const rows = tradeImages
        .filter((i) => i.user_id === Number(params[0]))
        .map((i) => ({ trade_id: i.trade_id, stage: i.stage }));
      return [rows];
    }

    // Trade voice notes
    if (sql === 'SELECT trade_id, duration_seconds, transcript FROM tj_trade_voice_notes WHERE user_id = ?') {
      const rows = tradeVoiceNotes
        .filter((v) => v.user_id === Number(params[0]))
        .map((v) => ({ trade_id: v.trade_id, duration_seconds: v.duration_seconds, transcript: v.transcript ?? null }));
      return [rows];
    }

    if (sql === 'SELECT mime_type, file_name, duration_seconds, transcript, audio_data FROM tj_trade_voice_notes WHERE trade_id = ? AND user_id = ? LIMIT 1') {
      const [tradeId, userId] = params;
      const note = tradeVoiceNotes.find((v) => v.trade_id === Number(tradeId) && v.user_id === Number(userId));
      return [note ? [{ mime_type: note.mime_type, file_name: note.file_name, duration_seconds: note.duration_seconds, transcript: note.transcript ?? null, audio_data: note.audio_data }] : []];
    }

    if (sql.startsWith('UPDATE tj_trade_voice_notes SET mime_type = ?')) {
      const [mimeType, fileName, durationSeconds, transcript, audioData, tradeId, userId] = params;
      const note = tradeVoiceNotes.find((v) => v.trade_id === Number(tradeId) && v.user_id === Number(userId));
      if (!note) return [{ affectedRows: 0 }];
      note.mime_type = mimeType;
      note.file_name = fileName;
      note.duration_seconds = durationSeconds ?? null;
      note.transcript = transcript ?? null;
      note.audio_data = audioData;
      note.created_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql.startsWith('INSERT INTO tj_trade_voice_notes')) {
      const [tradeId, userId, mimeType, fileName, durationSeconds, transcript, audioData] = params;
      if (tradeVoiceNotes.some((v) => v.trade_id === Number(tradeId))) {
        const err = new Error('Duplicate voice note');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const note = {
        id: nextVoiceId++,
        trade_id: Number(tradeId),
        user_id: Number(userId),
        mime_type: mimeType,
        file_name: fileName,
        duration_seconds: durationSeconds ?? null,
        transcript: transcript ?? null,
        audio_data: audioData,
        created_at: new Date(),
      };
      tradeVoiceNotes.push(note);
      return [{ insertId: note.id, affectedRows: 1 }];
    }

    if (sql === 'DELETE FROM tj_trade_voice_notes WHERE trade_id = ? AND user_id = ?') {
      const [tradeId, userId] = params;
      const beforeLen = tradeVoiceNotes.length;
      for (let i = tradeVoiceNotes.length - 1; i >= 0; i -= 1) {
        if (tradeVoiceNotes[i].trade_id === Number(tradeId) && tradeVoiceNotes[i].user_id === Number(userId)) {
          tradeVoiceNotes.splice(i, 1);
        }
      }
      return [{ affectedRows: beforeLen - tradeVoiceNotes.length }];
    }

    // MT5 connections
    if (sql.startsWith('SELECT id, label, server_name, account_login, connection_status')) {
      const rows = mt5Connections
        .filter((c) => c.user_id === Number(params[0]))
        .sort((a, b) => b.created_at - a.created_at)
        .map((c) => ({
          id: c.id,
          label: c.label,
          server_name: c.server_name,
          account_login: c.account_login,
          connection_status: c.connection_status,
          broker_name: c.broker_name,
          account_currency: c.account_currency,
          account_balance: c.account_balance,
          account_equity: c.account_equity,
          account_leverage: c.account_leverage,
          account_type: c.account_type,
          last_sync_status: c.last_sync_status,
          last_error: c.last_error,
          last_synced_at: c.last_synced_at,
          created_at: c.created_at,
        }));
      return [rows];
    }

    if (sql === 'SELECT id, label, server_name, account_login, encrypted_investor_password, connection_status, last_synced_at FROM tj_mt5_connections WHERE id = ? AND user_id = ? LIMIT 1') {
      const conn = mt5Connections.find((c) => c.id === Number(params[0]) && c.user_id === Number(params[1]));
      return [conn ? [{ ...conn }] : []];
    }

    if (sql.startsWith('INSERT INTO tj_mt5_connections')) {
      const [userId, label, serverName, accountLogin, encryptedPassword, connectionStatus, brokerName, accountCurrency, accountBalance, accountEquity, accountLeverage, accountType, lastSyncStatus, lastError] = params;
      const existing = mt5Connections.find(
        (c) => c.user_id === Number(userId) && c.server_name === serverName && c.account_login === accountLogin,
      );
      if (existing) {
        const err = new Error('Duplicate MT5 connection');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const conn = {
        id: nextMt5Id++,
        user_id: Number(userId),
        label,
        server_name: serverName,
        account_login: accountLogin,
        encrypted_investor_password: encryptedPassword,
        connection_status: connectionStatus || 'connected',
        broker_name: brokerName ?? null,
        account_currency: accountCurrency ?? null,
        account_balance: accountBalance ?? null,
        account_equity: accountEquity ?? null,
        account_leverage: accountLeverage ?? null,
        account_type: accountType ?? null,
        last_sync_status: lastSyncStatus || 'idle',
        last_error: lastError ?? null,
        last_synced_at: null,
        created_at: new Date(),
      };
      mt5Connections.push(conn);
      return [{ insertId: conn.id, affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_mt5_connections SET connection_status = ?, last_sync_status = ?, last_error = ? WHERE id = ? AND user_id = ?') {
      const [connectionStatus, lastSyncStatus, lastError, id, userId] = params;
      const conn = mt5Connections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (conn) {
        conn.connection_status = connectionStatus;
        conn.last_sync_status = lastSyncStatus;
        conn.last_error = lastError ?? null;
      }
      return [{ affectedRows: conn ? 1 : 0 }];
    }

    if (sql === 'UPDATE tj_mt5_connections SET connection_status = ?, broker_name = COALESCE(?, broker_name), account_currency = COALESCE(?, account_currency), account_balance = COALESCE(?, account_balance), account_equity = COALESCE(?, account_equity), account_leverage = COALESCE(?, account_leverage), account_type = COALESCE(?, account_type), last_sync_status = ?, last_error = ?, last_synced_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?') {
      const [connectionStatus, brokerName, currency, balance, equity, leverage, accountType, lastSyncStatus, lastError, id, userId] = params;
      const conn = mt5Connections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (conn) {
        conn.connection_status = connectionStatus;
        if (brokerName !== null && brokerName !== undefined) conn.broker_name = brokerName;
        if (currency !== null && currency !== undefined) conn.account_currency = currency;
        if (balance !== null && balance !== undefined) conn.account_balance = balance;
        if (equity !== null && equity !== undefined) conn.account_equity = equity;
        if (leverage !== null && leverage !== undefined) conn.account_leverage = leverage;
        if (accountType !== null && accountType !== undefined) conn.account_type = accountType;
        conn.last_sync_status = lastSyncStatus;
        conn.last_error = lastError ?? null;
        conn.last_synced_at = new Date();
      }
      return [{ affectedRows: conn ? 1 : 0 }];
    }

    if (sql === 'DELETE FROM tj_mt5_connections WHERE id = ? AND user_id = ?') {
      const idx = mt5Connections.findIndex((c) => c.id === Number(params[0]) && c.user_id === Number(params[1]));
      if (idx < 0) return [{ affectedRows: 0 }];
      mt5Connections.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    // Unified broker connections (tj_broker_connections)
    if (sql.includes('FROM tj_broker_connections WHERE user_id = ? ORDER BY created_at DESC')) {
      const userId = Number(params[0]);
      const rows = brokerConnections
        .filter((c) => c.user_id === userId)
        .sort((a, b) => b.created_at - a.created_at || b.id - a.id)
        .map((c) => ({ ...c }));
      return [rows];
    }

    if (sql.includes('FROM tj_broker_connections WHERE id = ? AND user_id = ? LIMIT 1')) {
      const row = brokerConnections.find((c) => c.id === Number(params[0]) && c.user_id === Number(params[1]));
      return [row ? [{ ...row }] : []];
    }

    if (sql.includes('FROM tj_broker_connections WHERE ingest_token_hash = ? AND provider_key = ? LIMIT 1')) {
      const row = brokerConnections.find((c) => c.ingest_token_hash === params[0] && c.provider_key === params[1]);
      return [row ? [{ ...row }] : []];
    }

    if (sql.includes("FROM tj_broker_connections WHERE connection_status = 'connected' AND auto_sync_enabled = 1 AND encrypted_credentials IS NOT NULL")) {
      const now = Date.now();
      const rows = brokerConnections
        .filter((c) => c.connection_status === 'connected' && Number(c.auto_sync_enabled) === 1 && c.encrypted_credentials && (!c.next_sync_at || new Date(c.next_sync_at).getTime() <= now))
        .map((c) => ({ ...c }));
      return [rows];
    }

    if (sql.startsWith('INSERT INTO tj_broker_connections')) {
      const [
        userId, tradingAccountId, providerKey, brokerId, brokerName, platformName, label,
        authMethod, environment, accountIdentifier, accountIdentifierMasked, serverName,
        encryptedCredentials, ingestTokenHash, connectionStatus, autoSyncEnabled,
        syncIntervalMinutes, syncTimezone, lastSyncCursor, nextSyncAt,
        lastSyncStatus, lastImportedCount, lastError,
        accountCurrency, accountBalance, accountEquity, accountLeverage, accountType, lastSyncedAt,
      ] = params;
      if (brokerConnections.some((c) => c.user_id === Number(userId) && c.provider_key === providerKey && c.account_identifier === accountIdentifier)) {
        const err = new Error('Duplicate broker connection');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const conn = {
        id: nextBrokerConnId++,
        user_id: Number(userId),
        trading_account_id: tradingAccountId === null || tradingAccountId === undefined ? null : Number(tradingAccountId),
        provider_key: providerKey,
        broker_id: brokerId,
        broker_name: brokerName,
        platform_name: platformName,
        label,
        auth_method: authMethod,
        environment: environment || 'live',
        account_identifier: accountIdentifier,
        account_identifier_masked: accountIdentifierMasked,
        server_name: serverName ?? null,
        encrypted_credentials: encryptedCredentials ?? null,
        ingest_token_hash: ingestTokenHash ?? null,
        connection_status: connectionStatus || 'connected',
        auto_sync_enabled: Number(autoSyncEnabled ?? 1),
        sync_interval_minutes: Number(syncIntervalMinutes ?? 15),
        sync_timezone: syncTimezone || 'UTC',
        last_sync_cursor: lastSyncCursor ?? null,
        next_sync_at: nextSyncAt ?? null,
        last_sync_status: lastSyncStatus || 'idle',
        last_imported_count: Number(lastImportedCount || 0),
        last_error: lastError ?? null,
        account_currency: accountCurrency ?? null,
        account_balance: accountBalance ?? null,
        account_equity: accountEquity ?? null,
        account_leverage: accountLeverage ?? null,
        account_type: accountType ?? null,
        last_synced_at: lastSyncedAt ?? null,
        created_at: new Date(),
        updated_at: new Date(),
      };
      brokerConnections.push(conn);
      return [{ insertId: conn.id, affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_broker_connections SET label = ?, auto_sync_enabled = ?, sync_interval_minutes = ?, sync_timezone = ?, next_sync_at = ? WHERE id = ? AND user_id = ?') {
      const [label, autoSyncEnabled, syncIntervalMinutes, syncTimezone, nextSyncAt, id, userId] = params;
      const conn = brokerConnections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (!conn) return [{ affectedRows: 0 }];
      conn.label = label;
      conn.auto_sync_enabled = Number(autoSyncEnabled);
      conn.sync_interval_minutes = Number(syncIntervalMinutes);
      conn.sync_timezone = syncTimezone;
      conn.next_sync_at = nextSyncAt ?? null;
      conn.updated_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_broker_connections SET trading_account_id = ? WHERE id = ? AND user_id = ?') {
      const [tradingAccountId, id, userId] = params;
      const conn = brokerConnections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (!conn) return [{ affectedRows: 0 }];
      conn.trading_account_id = tradingAccountId === null || tradingAccountId === undefined ? null : Number(tradingAccountId);
      conn.updated_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_broker_connections SET ingest_token_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?') {
      const [tokenHash, id, userId] = params;
      const conn = brokerConnections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (!conn) return [{ affectedRows: 0 }];
      conn.ingest_token_hash = tokenHash;
      conn.updated_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_broker_connections SET connection_status = ?, last_sync_status = ?, last_error = ?, encrypted_credentials = NULL, ingest_token_hash = NULL, auto_sync_enabled = 0, next_sync_at = NULL WHERE id = ? AND user_id = ?') {
      const [connectionStatus, lastSyncStatus, lastError, id, userId] = params;
      const conn = brokerConnections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (!conn) return [{ affectedRows: 0 }];
      conn.connection_status = connectionStatus;
      conn.last_sync_status = lastSyncStatus;
      conn.last_error = lastError ?? null;
      conn.encrypted_credentials = null;
      conn.ingest_token_hash = null;
      conn.auto_sync_enabled = 0;
      conn.next_sync_at = null;
      conn.updated_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql === 'UPDATE tj_broker_connections SET connection_status = ?, last_sync_status = ?, last_error = ?, next_sync_at = COALESCE(?, next_sync_at) WHERE id = ? AND user_id = ?') {
      const [connectionStatus, lastSyncStatus, lastError, nextSyncAt, id, userId] = params;
      const conn = brokerConnections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (!conn) return [{ affectedRows: 0 }];
      conn.connection_status = connectionStatus;
      conn.last_sync_status = lastSyncStatus;
      conn.last_error = lastError ?? null;
      if (nextSyncAt !== null && nextSyncAt !== undefined) conn.next_sync_at = nextSyncAt;
      conn.updated_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql.startsWith('UPDATE tj_broker_connections SET connection_status = ?, encrypted_credentials = COALESCE(?, encrypted_credentials)')) {
      const [
        connectionStatus, encryptedCredentials, ingestTokenHash,
        brokerName, platformName, accountCurrency, accountBalance, accountEquity, accountLeverage, accountType,
        lastSyncStatus, lastError, lastSyncCursor, lastImportedCount, nextSyncAt, lastSyncedAt,
        id, userId,
      ] = params;
      const conn = brokerConnections.find((c) => c.id === Number(id) && c.user_id === Number(userId));
      if (!conn) return [{ affectedRows: 0 }];
      conn.connection_status = connectionStatus;
      if (encryptedCredentials !== null && encryptedCredentials !== undefined) conn.encrypted_credentials = encryptedCredentials;
      if (ingestTokenHash !== null && ingestTokenHash !== undefined) conn.ingest_token_hash = ingestTokenHash;
      if (brokerName !== null && brokerName !== undefined) conn.broker_name = brokerName;
      if (platformName !== null && platformName !== undefined) conn.platform_name = platformName;
      if (accountCurrency !== null && accountCurrency !== undefined) conn.account_currency = accountCurrency;
      if (accountBalance !== null && accountBalance !== undefined) conn.account_balance = accountBalance;
      if (accountEquity !== null && accountEquity !== undefined) conn.account_equity = accountEquity;
      if (accountLeverage !== null && accountLeverage !== undefined) conn.account_leverage = accountLeverage;
      if (accountType !== null && accountType !== undefined) conn.account_type = accountType;
      conn.last_sync_status = lastSyncStatus;
      conn.last_error = lastError ?? null;
      if (lastSyncCursor !== null && lastSyncCursor !== undefined) conn.last_sync_cursor = lastSyncCursor;
      if (lastImportedCount !== null && lastImportedCount !== undefined) conn.last_imported_count = Number(lastImportedCount);
      conn.next_sync_at = nextSyncAt ?? null;
      if (lastSyncedAt !== null && lastSyncedAt !== undefined) conn.last_synced_at = lastSyncedAt;
      conn.updated_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (sql === 'DELETE FROM tj_broker_connections WHERE id = ? AND user_id = ?') {
      const idx = brokerConnections.findIndex((c) => c.id === Number(params[0]) && c.user_id === Number(params[1]));
      if (idx < 0) return [{ affectedRows: 0 }];
      brokerConnections.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    // Broker sync logs
    if (sql.startsWith('INSERT INTO tj_broker_sync_logs')) {
      const [userId, connectionId, source, accountLabel, status, importedCount, skippedCount, message] = params;
      const entry = {
        id: nextSyncLogId++,
        user_id: Number(userId),
        connection_id: connectionId === null || connectionId === undefined ? null : Number(connectionId),
        source: String(source || 'mt5'),
        account_label: String(accountLabel || ''),
        status: String(status || 'success'),
        imported_count: Number(importedCount || 0),
        skipped_count: Number(skippedCount || 0),
        message: message ? String(message) : null,
        created_at: new Date(),
      };
      brokerSyncLogs.push(entry);
      return [{ insertId: entry.id, affectedRows: 1 }];
    }

    if (sql === 'SELECT id, connection_id, source, account_label, status, imported_count, skipped_count, message, created_at FROM tj_broker_sync_logs WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 20') {
      const userId = Number(params[0]);
      const rows = brokerSyncLogs
        .filter((l) => l.user_id === userId)
        .sort((a, b) => b.created_at - a.created_at || b.id - a.id)
        .slice(0, 20)
        .map((l) => ({ ...l }));
      return [rows];
    }

    // Trades
    if (sql === 'SELECT external_account, created_at FROM tj_trades WHERE user_id = ? AND external_source = ?') {
      const [userId, source] = params;
      const rows = trades
        .filter((t) => t.user_id === Number(userId) && t.external_source === source)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((t) => ({ external_account: t.external_account, created_at: t.created_at }));
      return [rows];
    }

    if (sql === "SELECT external_source, external_account, created_at FROM tj_trades WHERE user_id = ? AND external_source IN ('mt5', 'csv')") {
      const [userId] = params;
      const rows = trades
        .filter((t) => t.user_id === Number(userId) && (t.external_source === 'mt5' || t.external_source === 'csv'))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((t) => ({ external_source: t.external_source, external_account: t.external_account, created_at: t.created_at }));
      return [rows];
    }

    if (sql === 'SELECT external_source, external_account, account_id, created_at FROM tj_trades WHERE user_id = ? AND external_source IS NOT NULL') {
      const [userId] = params;
      const rows = trades
        .filter((t) => t.user_id === Number(userId) && t.external_source)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((t) => ({ external_source: t.external_source, external_account: t.external_account, account_id: t.account_id, created_at: t.created_at }));
      return [rows];
    }

    if (sql === 'SELECT external_ticket FROM tj_trades WHERE user_id = ? AND external_source = ? AND external_account = ?') {
      const [userId, source, account] = params;
      const rows = trades
        .filter((t) => t.user_id === Number(userId) && t.external_source === source && t.external_account === account && t.external_ticket)
        .map((t) => ({ external_ticket: t.external_ticket }));
      return [rows];
    }

    if (sql === 'SELECT id, external_ticket FROM tj_trades WHERE user_id = ? AND external_source = ? AND external_account = ?') {
      const [userId, source, account] = params;
      const rows = trades
        .filter((t) => t.user_id === Number(userId) && t.external_source === source && t.external_account === account && t.external_ticket)
        .map((t) => ({ id: t.id, external_ticket: t.external_ticket }));
      return [rows];
    }

    if (sql === 'SELECT id, external_source FROM tj_trades WHERE id = ? AND user_id = ? LIMIT 1' || sql === 'SELECT external_source FROM tj_trades WHERE id = ? AND user_id = ? LIMIT 1') {
      const t = trades.find((row) => row.id === Number(params[0]) && row.user_id === Number(params[1]));
      return [t ? [{ id: t.id, external_source: t.external_source }] : []];
    }

    if (sql === 'SELECT id FROM tj_trades WHERE id = ? AND user_id = ? LIMIT 1') {
      const t = trades.find((row) => row.id === Number(params[0]) && row.user_id === Number(params[1]));
      return [t ? [{ id: t.id }] : []];
    }

    if (sql.startsWith('INSERT INTO tj_trades')) {
      const [
        userId, pair, direction, entry, stopLoss, takeProfit, exitPrice,
        tradeDate, tradeTime, positionSize, pnl, commission, swap, grossPnl, pnlMode, quoteToUsdRate,
        tradingSession, sessionMode, tradeTimezone,
        strategy, emotion, discipline, notes, plannedRR, realizedR, priceMode, stopLossPips, takeProfitPips,
        externalSource, externalAccount, externalTicket,
        accountId, brokerName, assetClass, exitDate, exitTime, contractSize, otherFees,
        accountCurrency, pipsResult, durationSeconds, orderId, positionId, tradeStatus, importBatchId, rawSourceJson,
      ] = params;
      if (
        externalSource &&
        externalAccount &&
        externalTicket &&
        trades.some(
          (t) =>
            t.user_id === Number(userId) &&
            t.external_source === externalSource &&
            t.external_account === externalAccount &&
            t.external_ticket === externalTicket,
        )
      ) {
        const err = new Error('Duplicate external trade');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const trade = {
        id: nextTradeId++,
        user_id: Number(userId),
        pair,
        direction,
        entry,
        stop_loss: stopLoss ?? null,
        take_profit: takeProfit ?? null,
        exit_price: exitPrice ?? null,
        trade_date: tradeDate,
        trade_time: tradeTime ?? null,
        position_size: positionSize ?? null,
        pnl: pnl ?? null,
        commission: commission ?? null,
        swap: swap ?? null,
        gross_pnl: grossPnl ?? null,
        pnl_mode: pnlMode ?? null,
        quote_to_usd_rate: quoteToUsdRate ?? null,
        trading_session: tradingSession ?? null,
        session_mode: sessionMode ?? null,
        trade_timezone: tradeTimezone ?? null,
        strategy: strategy || null,
        emotion: emotion || null,
        discipline: discipline || null,
        notes: notes || null,
        planned_rr: plannedRR ?? null,
        realized_r: realizedR ?? null,
        price_mode: priceMode || 'price',
        stop_loss_pips: stopLossPips ?? null,
        take_profit_pips: takeProfitPips ?? null,
        external_source: externalSource ?? null,
        external_account: externalAccount ?? null,
        external_ticket: externalTicket ?? null,
        account_id: accountId === undefined || accountId === null ? null : Number(accountId),
        broker_name: brokerName ?? null,
        asset_class: assetClass ?? null,
        exit_date: exitDate ?? null,
        exit_time: exitTime ?? null,
        contract_size: contractSize ?? null,
        other_fees: otherFees ?? null,
        account_currency: accountCurrency ?? null,
        pips_result: pipsResult ?? null,
        duration_seconds: durationSeconds ?? null,
        order_id: orderId ?? null,
        position_id: positionId ?? null,
        trade_status: tradeStatus ?? null,
        import_batch_id: importBatchId === undefined || importBatchId === null ? null : Number(importBatchId),
        raw_source_json: rawSourceJson ?? null,
        created_at: new Date(),
      };
      trades.push(trade);
      return [{ insertId: trade.id, affectedRows: 1 }];
    }

    if (sql.startsWith('UPDATE tj_trades SET account_id = COALESCE(account_id, ?), exit_price = ?')) {
      const [
        accountId, exitPrice, exitDate, exitTime, positionSize, pnl, commission, swap, grossPnl,
        otherFees, pipsResult, durationSeconds, tradeStatus, rawSourceJson,
        stopLoss, takeProfit, plannedRR, realizedR,
        userId, externalSource, externalAccount, externalTicket,
      ] = params;
      const trade = trades.find(
        (t) =>
          t.user_id === Number(userId) &&
          t.external_source === externalSource &&
          t.external_account === externalAccount &&
          t.external_ticket === externalTicket,
      );
      if (!trade) return [{ affectedRows: 0 }];
      const nextAccountId = trade.account_id ?? (accountId === null || accountId === undefined ? null : Number(accountId));
      const nextStopLoss = trade.stop_loss ?? (stopLoss ?? null);
      const nextTakeProfit = trade.take_profit ?? (takeProfit ?? null);
      const changed =
        trade.account_id !== nextAccountId ||
        trade.exit_price !== (exitPrice ?? null) ||
        trade.exit_date !== (exitDate ?? null) ||
        trade.exit_time !== (exitTime ?? null) ||
        trade.position_size !== (positionSize ?? trade.position_size) ||
        trade.pnl !== (pnl ?? null) ||
        trade.commission !== (commission ?? null) ||
        trade.swap !== (swap ?? null) ||
        trade.gross_pnl !== (grossPnl ?? null) ||
        trade.other_fees !== (otherFees ?? null) ||
        trade.pips_result !== (pipsResult ?? null) ||
        trade.duration_seconds !== (durationSeconds ?? null) ||
        trade.trade_status !== (tradeStatus ?? trade.trade_status);
      Object.assign(trade, {
        account_id: nextAccountId,
        exit_price: exitPrice ?? null,
        exit_date: exitDate ?? null,
        exit_time: exitTime ?? null,
        position_size: positionSize ?? trade.position_size,
        pnl: pnl ?? null,
        commission: commission ?? null,
        swap: swap ?? null,
        gross_pnl: grossPnl ?? null,
        other_fees: otherFees ?? null,
        pips_result: pipsResult ?? null,
        duration_seconds: durationSeconds ?? null,
        trade_status: tradeStatus ?? trade.trade_status,
        raw_source_json: rawSourceJson ?? trade.raw_source_json,
        stop_loss: nextStopLoss,
        take_profit: nextTakeProfit,
        planned_rr: trade.planned_rr ?? (plannedRR ?? null),
        realized_r: realizedR ?? trade.realized_r,
      });
      return [{ affectedRows: changed ? 1 : 0 }];
    }

    if (sql.startsWith('UPDATE tj_trades SET exit_price = ?')) {
      const [
        exitPrice, exitDate, exitTime, positionSize, pnl, commission, swap, grossPnl,
        otherFees, pipsResult, durationSeconds, tradeStatus, importBatchId, rawSourceJson,
        notes, stopLoss, takeProfit, plannedRR, realizedR,
        userId, externalSource, externalAccount, externalTicket,
      ] = params;
      const trade = trades.find(
        (t) =>
          t.user_id === Number(userId) &&
          t.external_source === externalSource &&
          t.external_account === externalAccount &&
          t.external_ticket === externalTicket,
      );
      if (!trade) return [{ affectedRows: 0 }];
      Object.assign(trade, {
        exit_price: exitPrice ?? null,
        exit_date: exitDate ?? null,
        exit_time: exitTime ?? null,
        position_size: positionSize ?? trade.position_size,
        pnl: pnl ?? null,
        commission: commission ?? null,
        swap: swap ?? null,
        gross_pnl: grossPnl ?? null,
        other_fees: otherFees ?? null,
        pips_result: pipsResult ?? null,
        duration_seconds: durationSeconds ?? null,
        trade_status: tradeStatus ?? trade.trade_status,
        import_batch_id: importBatchId ?? trade.import_batch_id,
        raw_source_json: rawSourceJson ?? trade.raw_source_json,
        notes: notes || trade.notes,
        stop_loss: stopLoss ?? trade.stop_loss,
        take_profit: takeProfit ?? trade.take_profit,
        planned_rr: plannedRR ?? trade.planned_rr,
        realized_r: realizedR ?? trade.realized_r,
      });
      return [{ affectedRows: 1 }];
    }

    if (sql.startsWith('UPDATE tj_trades SET')) {
      const [
        pair, direction, entry, stopLoss, takeProfit, exitPrice,
        tradeDate, tradeTime, positionSize, pnl, commission, swap, grossPnl, pnlMode, quoteToUsdRate,
        tradingSession, sessionMode, tradeTimezone,
        strategy, emotion, discipline, notes, plannedRR, realizedR, priceMode, stopLossPips, takeProfitPips,
        accountId,
        tradeId, userId,
      ] = params;
      const trade = trades.find((t) => t.id === Number(tradeId) && t.user_id === Number(userId));
      if (!trade) return [{ affectedRows: 0 }];
      Object.assign(trade, {
        pair,
        direction,
        entry,
        stop_loss: stopLoss ?? null,
        take_profit: takeProfit ?? null,
        exit_price: exitPrice ?? null,
        trade_date: tradeDate,
        trade_time: tradeTime ?? null,
        position_size: positionSize ?? null,
        pnl: pnl ?? null,
        commission: commission ?? null,
        swap: swap ?? null,
        gross_pnl: grossPnl ?? null,
        pnl_mode: pnlMode ?? null,
        quote_to_usd_rate: quoteToUsdRate ?? null,
        trading_session: tradingSession ?? null,
        session_mode: sessionMode ?? null,
        trade_timezone: tradeTimezone ?? null,
        strategy: strategy || null,
        emotion: emotion || null,
        discipline: discipline || null,
        notes: notes || null,
        planned_rr: plannedRR ?? null,
        realized_r: realizedR ?? null,
        price_mode: priceMode || 'price',
        stop_loss_pips: stopLossPips ?? null,
        take_profit_pips: takeProfitPips ?? null,
        account_id: accountId === undefined ? trade.account_id : (accountId === null ? null : Number(accountId)),
      });
      return [{ affectedRows: 1 }];
    }

    if (sql === 'DELETE FROM tj_trades WHERE id = ? AND user_id = ?') {
      const tradeId = Number(params[0]);
      const userId = Number(params[1]);
      const idx = trades.findIndex((t) => t.id === tradeId && t.user_id === userId);
      if (idx < 0) return [{ affectedRows: 0 }];
      trades.splice(idx, 1);
      for (let i = tradeImages.length - 1; i >= 0; i -= 1) {
        if (tradeImages[i].trade_id === tradeId && tradeImages[i].user_id === userId) {
          tradeImages.splice(i, 1);
        }
      }
      for (let i = tradeVoiceNotes.length - 1; i >= 0; i -= 1) {
        if (tradeVoiceNotes[i].trade_id === tradeId && tradeVoiceNotes[i].user_id === userId) {
          tradeVoiceNotes.splice(i, 1);
        }
      }
      return [{ affectedRows: 1 }];
    }

    if (sql.includes('FROM tj_trades WHERE id = ? AND user_id = ?')) {
      const t = trades.find((row) => row.id === Number(params[0]) && row.user_id === Number(params[1]));
      return [t ? [{ ...t }] : []];
    }

    if (sql.includes('FROM tj_trades WHERE import_batch_id = ? AND user_id = ?')) {
      const batchId = Number(params[0]);
      const userId = Number(params[1]);
      const rows = trades
        .filter((t) => t.import_batch_id === batchId && t.user_id === userId)
        .sort((a, b) => a.id - b.id)
        .map((t) => ({ ...t }));
      return [rows];
    }

    if (sql.includes('FROM tj_trades WHERE user_id = ?') && sql.includes('ORDER BY trade_date DESC, id DESC')) {
      let idx = 0;
      const userId = Number(params[idx++]);
      const accountIdFilter = sql.includes('account_id = ?') ? Number(params[idx++]) : null;
      const manualOnly = sql.includes('account_id IS NULL');
      const rows = trades
        .filter((t) => {
          if (t.user_id !== userId) return false;
          if (accountIdFilter !== null && t.account_id !== accountIdFilter) return false;
          if (manualOnly && t.account_id !== null) return false;
          return true;
        })
        .sort((a, b) => b.trade_date.localeCompare(a.trade_date) || b.id - a.id)
        .map((t) => ({ ...t }));
      return [rows];
    }

    if (sql.includes('FROM tj_trades WHERE user_id = ?') && sql.includes('ORDER BY trade_date ASC, id ASC')) {
      let idx = 0;
      const userId = Number(params[idx++]);
      const from = sql.includes('trade_date >= ?') ? params[idx++] : null;
      const to = sql.includes('trade_date <= ?') ? params[idx++] : null;
      const accountIdFilter = sql.includes('account_id = ?') ? Number(params[idx++]) : null;
      const manualOnly = sql.includes('account_id IS NULL');
      const rows = trades
        .filter((t) => {
          if (t.user_id !== userId) return false;
          if (from && t.trade_date < from) return false;
          if (to && t.trade_date > to) return false;
          if (accountIdFilter !== null && t.account_id !== accountIdFilter) return false;
          if (manualOnly && t.account_id !== null) return false;
          return true;
        })
        .sort((a, b) => a.trade_date.localeCompare(b.trade_date) || a.id - b.id)
        .map((t) => ({ ...t }));
      return [rows];
    }

    return [[]];
  }

  async function query(rawSql, params = []) {
    return execute(rawSql, params);
  }

  async function getConnection() {
    return {
      execute,
      query,
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    };
  }

  return { execute, query, getConnection };
}

module.exports = { createInMemoryDb };

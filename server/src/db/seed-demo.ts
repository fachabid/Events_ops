import { pool, query } from './client.js';
import crypto from 'crypto';

async function seedDemoData() {
  console.log('🌱 Injection des données de démonstration pour EventOps...');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Récupération de l'administrateur
    const userRes = await client.query("SELECT id, name FROM users WHERE role = 'ADMIN' LIMIT 1");
    const adminUser = userRes.rows[0];
    const adminId = adminUser ? adminUser.id : null;

    // 2. Création de 3 Endpoints réalistes
    console.log('  -> Création des endpoints de démonstration...');
    const endpointsData = [
      {
        name: 'Stripe Webhooks (Paiements)',
        url: 'http://localhost:4000/webhook/success',
        secret: 'sec_live_99a8b7c6d5e4f3a2b1c0998877',
        maxRetries: 5,
        isActive: true,
      },
      {
        name: 'Service Facturation (Instable)',
        url: 'http://localhost:4000/webhook/flaky',
        secret: 'sec_live_flaky_service_secret_123',
        maxRetries: 3,
        isActive: true,
      },
      {
        name: 'Ancien ERP Comptabilité (Panne)',
        url: 'http://localhost:4000/webhook/fail',
        secret: 'sec_live_legacy_erp_secret_456',
        maxRetries: 3,
        isActive: true,
      },
    ];

    const endpointIds: string[] = [];
    for (const ep of endpointsData) {
      const res = await client.query(
        `INSERT INTO endpoints (name, url, secret, is_active)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [ep.name, ep.url, ep.secret, ep.isActive]
      );
      endpointIds.push(res.rows[0].id);

      // Création du coupe-circuit associé
      await client.query(
        `INSERT INTO circuit_breakers (endpoint_id, state, consecutive_failures)
         VALUES ($1, 'CLOSED', 0)
         ON CONFLICT (endpoint_id) DO NOTHING`,
        [res.rows[0].id]
      );
    }

    const [stripeEndpointId, flakyEndpointId, failEndpointId] = endpointIds;

    // 3. Création d'événements réalistes avec historique de tentatives
    console.log('  -> Création des événements et des tentatives...');

    // A. Événement 1 : LIVRÉ (DELIVERED)
    const ev1 = await client.query(
      `INSERT INTO events (
        endpoint_id, idempotency_key, event_type, payload, headers,
        status, attempts_count, max_retries, delivered_at, created_at, updated_at
      ) VALUES (
        $1, $2, 'payment_intent.succeeded', $3, '{"content-type": "application/json"}',
        'DELIVERED', 1, 5, NOW(), NOW() - INTERVAL '15 minutes', NOW() - INTERVAL '15 minutes'
      ) RETURNING id`,
      [
        stripeEndpointId,
        'idem_' + crypto.randomUUID(),
        JSON.stringify({
          id: 'pi_3MtwBwLkdIwHu7ix28a3tqPa',
          amount: 8900,
          currency: 'eur',
          customer: 'cus_N4mQwKl8',
          status: 'succeeded',
        }),
      ]
    );

    await client.query(
      `INSERT INTO delivery_attempts (
        event_id, endpoint_id, attempt_number, response_status,
        response_headers, response_body_snippet, latency_ms, created_at
      ) VALUES (
        $1, $2, 1, 200,
        '{"content-type": "application/json"}',
        '{"status": "ok", "message": "Paiement enregistré dans le grand livre."}',
        38, NOW() - INTERVAL '15 minutes'
      )`,
      [ev1.rows[0].id, stripeEndpointId]
    );

    // B. Événement 2 : EN ATTENTE / RETRY (PENDING)
    const ev2 = await client.query(
      `INSERT INTO events (
        endpoint_id, idempotency_key, event_type, payload, headers,
        status, attempts_count, max_retries, next_retry_at, created_at, updated_at
      ) VALUES (
        $1, $2, 'invoice.created', $3, '{"content-type": "application/json"}',
        'PENDING', 1, 3, NOW() + INTERVAL '2 minutes', NOW() - INTERVAL '2 minutes', NOW()
      ) RETURNING id`,
      [
        flakyEndpointId,
        'idem_' + crypto.randomUUID(),
        JSON.stringify({
          invoice_id: 'inv_2026_0981',
          total: 1450.50,
          items_count: 3,
        }),
      ]
    );

    await client.query(
      `INSERT INTO delivery_attempts (
        event_id, endpoint_id, attempt_number, response_status,
        response_headers, response_body_snippet, error_message, latency_ms, created_at
      ) VALUES (
        $1, $2, 1, 503,
        '{"content-type": "application/json"}',
        '{"error": "Service Temporarily Unavailable"}',
        'HTTP 503 Service Unavailable (backoff programmé)',
        142, NOW() - INTERVAL '2 minutes'
      )`,
      [ev2.rows[0].id, flakyEndpointId]
    );

    // C. Événement 3 : DEAD LETTER QUEUE (DEAD_LETTER) - Pour tester le bouton de rejeu !
    const ev3 = await client.query(
      `INSERT INTO events (
        endpoint_id, idempotency_key, event_type, payload, headers,
        status, attempts_count, max_retries, created_at, updated_at
      ) VALUES (
        $1, $2, 'customer.subscription.deleted', $3, '{"content-type": "application/json"}',
        'DEAD_LETTER', 3, 3, NOW() - INTERVAL '1 hour', NOW() - INTERVAL '40 minutes'
      ) RETURNING id`,
      [
        failEndpointId,
        'idem_' + crypto.randomUUID(),
        JSON.stringify({
          subscription_id: 'sub_enterprise_premium_99',
          reason: 'cancellation_requested',
          canceled_at: Math.floor(Date.now() / 1000),
        }),
      ]
    );

    // 3 tentatives échouées pour l'événement DLQ
    for (let i = 1; i <= 3; i++) {
      await client.query(
        `INSERT INTO delivery_attempts (
          event_id, endpoint_id, attempt_number, response_status,
          response_body_snippet, error_message, latency_ms, created_at
        ) VALUES (
          $1, $2, $3, 500,
          '{"error": "Internal Database Connection Timeout"}',
          'HTTP 500 Internal Server Error',
          210, NOW() - INTERVAL '${60 - i * 10} minutes'
        )`,
        [ev3.rows[0].id, failEndpointId, i]
      );
    }

    // 4. Création de Tâches Cron (Schedules)
    console.log('  -> Création des tâches cron...');
    await client.query(
      `INSERT INTO schedules (name, endpoint_id, cron_expression, event_type, payload, is_active, next_run_at)
       VALUES 
       ('Rapport Financier Quotidien', $1, '0 9 * * *', 'report.daily', '{"report": "daily_financial_summary"}', true, NOW() + INTERVAL '1 day'),
       ('Sonde de Disponibilité Système', $2, '*/5 * * * *', 'health.check', '{"check": "ping", "type": "system_heartbeat"}', true, NOW() + INTERVAL '5 minutes')`,
      [stripeEndpointId, flakyEndpointId]
    );

    // 5. Création d'une Clé d'API
    console.log('  -> Création d une clé d API de démonstration...');
    const rawKey = 'ev_live_demo_microservice_checkout_key_12345';
    const keyHash = crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
    await client.query(
      `INSERT INTO api_keys (name, key_prefix, key_hash, permissions)
       VALUES ('Microservice Paiement Checkout', 'ev_live_demo_mic', $1, '["events:write"]')
       ON CONFLICT (key_hash) DO NOTHING`,
      [keyHash]
    );

    // 6. Enregistrement d'actions dans la piste d'audit
    console.log('  -> Consignation dans la piste d audit...');
    const auditEntries = [
      { action: 'LOGIN', type: 'user', details: { ip: '127.0.0.1', method: 'password' } },
      { action: 'ENDPOINT_CREATED', type: 'endpoint', details: { name: 'Stripe Webhooks (Paiements)' } },
      { action: 'SCHEDULE_CREATED', type: 'schedule', details: { cron: '0 9 * * *' } },
      { action: 'API_KEY_CREATED', type: 'api_key', details: { name: 'Microservice Paiement Checkout' } },
    ];

    for (const a of auditEntries) {
      await client.query(
        `INSERT INTO audit_logs (user_id, action, target_type, details, ip_address, user_agent)
         VALUES ($1, $2, $3, $4, '127.0.0.1', 'Mozilla/5.0 (EventOps Console Operator)')`,
        [adminId, a.action, a.type, JSON.stringify(a.details)]
      );
    }

    await client.query('COMMIT');
    console.log('✅ Données de démonstration injectées avec succès !');
    console.log('   - 3 endpoints créés (Succès, Flaky, DLQ)');
    console.log('   - 3 événements avec tentatives et statuts variés');
    console.log('   - 2 planifications cron actives');
    console.log('   - 1 clé d API');
    console.log('   - 4 entrées dans la piste d audit');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Erreur lors de l injection des données démo :', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seedDemoData();

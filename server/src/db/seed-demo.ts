import { pool } from './client.js';
import crypto from 'crypto';
import { AuthService } from '../services/auth.js';

/**
 * Script de réinitialisation et de peuplement de démonstration pour EventOps.
 * Génère des scénarios réels de production : FinTech, E-Commerce, Notifications, ERP Legacy et Partenaires CRM.
 */
const CONFIRM_FLAG = '--erase-all-data';
const NOT_EMPTY_FLAG = '--even-if-not-empty';
const DEMO_OPERATOR = 'sarah.ops@eventops.local';

async function seedDemoData() {
  // Ce script EFFACE toutes les données (utilisateurs compris) : il exige une confirmation explicite.
  if (!process.argv.includes(CONFIRM_FLAG)) {
    console.error(
      `⛔ Ce script efface TOUTES les données de la base (événements, destinations, clés d'API, utilisateurs, audit)\n` +
        `   puis la remplit avec des données de démonstration. Ne l'utilisez jamais sur une instance réelle.\n` +
        `   Pour confirmer, relancez avec : ${CONFIRM_FLAG}\n` +
        `   Exemple : npm run seed:demo -- ${CONFIRM_FLAG}`,
    );
    process.exit(1);
  }
  const client = await pool.connect();
  try {
    // Une base qui contient des destinations sans venir de la démo est sans doute une vraie instance
    const { rows } = await client.query(
      `SELECT (SELECT COUNT(*)::int FROM endpoints) AS endpoints, EXISTS (SELECT 1 FROM users WHERE email = $1) AS is_demo`,
      [DEMO_OPERATOR],
    );
    if (rows[0].endpoints > 0 && !rows[0].is_demo && !process.argv.includes(NOT_EMPTY_FLAG)) {
      console.error(
        `⛔ Rien n'a été effacé : cette base contient déjà ${rows[0].endpoints} destination(s) et ne vient pas de la démonstration.\n` +
          `   Pour l'effacer quand même, ajoutez : ${NOT_EMPTY_FLAG}`,
      );
      process.exitCode = 1;
      return;
    }

    console.log('🔄 Réinitialisation de la base de données EventOps...');
    await client.query('BEGIN');

    // 1. Purge propre en cascade de toutes les données opérationnelles
    console.log('  -> Purge des tables existantes (TRUNCATE CASCADE)...');
    await client.query(`
      TRUNCATE TABLE 
        delivery_attempts,
        events,
        circuit_breakers,
        schedules,
        api_keys,
        audit_logs,
        endpoints,
        users
      CASCADE;
    `);

    // 2. Création des utilisateurs avec rôles RBAC
    console.log('  -> Création des utilisateurs opérationnels...');
    // Un mot de passe par exécution : rien d'utilisable n'est publié dans le dépôt
    const demoPassword = process.env.DEMO_PASSWORD || crypto.randomBytes(12).toString('base64url');
    const demoPasswordHash = await AuthService.hashPassword(demoPassword);

    const adminUserRes = await client.query(
      `INSERT INTO users (email, password_hash, name, role, is_active, last_login_at, created_at)
       VALUES ($1, $2, 'Directeur Technique & SRE', 'ADMIN', true, NOW() - INTERVAL '12 minutes', NOW() - INTERVAL '30 days')
       RETURNING id`,
      ['admin@eventops.local', demoPasswordHash]
    );
    const adminId = adminUserRes.rows[0].id;

    const opUserRes = await client.query(
      `INSERT INTO users (email, password_hash, name, role, is_active, last_login_at, created_at)
       VALUES ($1, $2, 'Sarah Connor (Ops L2)', 'OPERATOR', true, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '15 days')
       RETURNING id`,
      [DEMO_OPERATOR, demoPasswordHash]
    );
    const operatorId = opUserRes.rows[0].id;

    await client.query(
      `INSERT INTO users (email, password_hash, name, role, is_active, last_login_at, created_at)
       VALUES ($1, $2, 'Marc Lemoine (Auditeur SOC2)', 'VIEWER', true, NOW() - INTERVAL '1 day', NOW() - INTERVAL '7 days')`,
      ['auditeur@compliance.internal', demoPasswordHash]
    );

    // 3. Création des Endpoints & États des Coupe-Circuits
    console.log('  -> Création des destinations de microservices...');
    const endpointsConfig = [
      {
        key: 'stripe',
        name: 'Stripe Gateway (Paiements & Abonnements)',
        url: 'https://billing.eventops.internal/api/v1/webhooks/stripe',
        secret: 'whsec_live_99a8b7c6d5e4f3a2b1c0998877',
        isActive: true,
        circuitState: 'CLOSED',
        failures: 0,
      },
      {
        key: 'shopify',
        name: 'Shopify Logistics (Commandes & Livraisons)',
        url: 'https://shipping.eventops.internal/api/v1/fulfillment',
        secret: 'whsec_live_shopify_fulfillment_sec_456',
        isActive: true,
        circuitState: 'CLOSED',
        failures: 0,
      },
      {
        key: 'notifications',
        name: 'Service de Notifications (SMS Twilio & Resend)',
        url: 'https://notifications.eventops.internal/webhooks/push',
        secret: 'whsec_live_push_notifications_secret_789',
        isActive: true,
        circuitState: 'CLOSED',
        failures: 1,
      },
      {
        key: 'legacy_erp',
        name: 'ERP Comptabilité SAP/Sage (Système Critique Legacy)',
        url: 'https://legacy-erp.internal:8443/accounting/ledger',
        secret: 'whsec_live_legacy_sap_accounting_secret_321',
        isActive: true,
        circuitState: 'OPEN', // Coupe-circuit OUVERT pour tester le réarmement !
        failures: 5,
        openedAtInterval: '35 minutes',
        nextProbeInterval: '25 minutes',
      },
      {
        key: 'crm_partner',
        name: 'Hubspot & Salesforce CRM Sync (Partenaire Externe)',
        url: 'https://api.partner-crm.example/v2/contacts/webhook',
        secret: 'whsec_live_partner_crm_webhook_sec_654',
        isActive: true,
        circuitState: 'HALF_OPEN',
        failures: 3,
        openedAtInterval: '2 hours',
        nextProbeInterval: '5 minutes',
      },
    ];

    const endpointMap: Record<string, string> = {};

    for (const ep of endpointsConfig) {
      const epRes = await client.query(
        `INSERT INTO endpoints (name, url, secret, is_active, created_at)
         VALUES ($1, $2, $3, $4, NOW() - INTERVAL '20 days')
         RETURNING id`,
        [ep.name, ep.url, ep.secret, ep.isActive]
      );
      const epId = epRes.rows[0].id;
      endpointMap[ep.key] = epId;

      if (ep.circuitState === 'OPEN') {
        await client.query(
          `INSERT INTO circuit_breakers (endpoint_id, state, consecutive_failures, opened_at, next_probe_at, last_failure_at)
           VALUES ($1, 'OPEN', $2, NOW() - INTERVAL '${ep.openedAtInterval}', NOW() + INTERVAL '${ep.nextProbeInterval}', NOW() - INTERVAL '35 minutes')`,
          [epId, ep.failures]
        );
      } else if (ep.circuitState === 'HALF_OPEN') {
        await client.query(
          `INSERT INTO circuit_breakers (endpoint_id, state, consecutive_failures, opened_at, next_probe_at, last_failure_at)
           VALUES ($1, 'HALF_OPEN', $2, NOW() - INTERVAL '${ep.openedAtInterval}', NOW() + INTERVAL '${ep.nextProbeInterval}', NOW() - INTERVAL '10 minutes')`,
          [epId, ep.failures]
        );
      } else {
        await client.query(
          `INSERT INTO circuit_breakers (endpoint_id, state, consecutive_failures, last_failure_at)
           VALUES ($1, 'CLOSED', $2, ${ep.failures > 0 ? "NOW() - INTERVAL '1 hour'" : 'NULL'})`,
          [epId, ep.failures]
        );
      }
    }

    // 4. Création des Clés d'API M2M
    console.log('  -> Création des clés d API machine-to-machine...');
    const apiKeysData = [
      {
        name: 'Microservice Checkout & Facturation (Prod)',
        prefix: 'ev_live_chk_99a1',
        rawKey: 'ev_live_chk_99a1bc2d3e4f5a6b7c8d9e0f1a2b3c4',
        permissions: ['events:write', 'events:read'],
        isActive: true,
        lastUsedInterval: '4 minutes',
      },
      {
        name: 'Passerelle E-Commerce Shopify US (Prod)',
        prefix: 'ev_live_shp_44d2',
        rawKey: 'ev_live_shp_44d2e3f4a5b6c7d8e9f0a1b2c3d4e5f',
        permissions: ['events:write'],
        isActive: true,
        lastUsedInterval: '14 minutes',
      },
      {
        name: 'Worker d Alertes Push & SMS Twilio',
        prefix: 'ev_live_not_77b3',
        rawKey: 'ev_live_not_77b3c4d5e6f7a8b9c0d1e2f3a4b5c6d',
        permissions: ['events:write'],
        isActive: true,
        lastUsedInterval: '1 hour',
      },
      {
        name: 'Pipeline d Ingestion Data Analytics (Staging)',
        prefix: 'ev_live_stg_11c8',
        rawKey: 'ev_live_stg_11c8d9e0f1a2b3c4d5e6f7a8b9c0d1e',
        permissions: ['events:read'],
        isActive: false, // Révoquée pour tester le filtre des clés inactives
        lastUsedInterval: '18 days',
      },
    ];

    for (const key of apiKeysData) {
      const hash = AuthService.hashApiKey(key.rawKey);
      await client.query(
        `INSERT INTO api_keys (name, key_prefix, key_hash, permissions, is_active, last_used_at, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW() - INTERVAL '${key.lastUsedInterval}', NOW() - INTERVAL '15 days')`,
        [key.name, key.prefix, hash, JSON.stringify(key.permissions), key.isActive]
      );
    }

    // 5. Création des Tâches Cron (Schedules)
    console.log('  -> Création des tâches récurrentes planifiées (Cron)...');
    const schedulesData = [
      {
        name: 'Rapprochement bancaire nocturne',
        endpointId: endpointMap.stripe,
        cron: '0 2 * * *',
        eventType: 'finance.reconciliation.nightly',
        payload: { scope: 'all_merchants', auto_settle: true, currency: 'EUR' },
        isActive: true,
        nextRunInterval: '14 hours',
        lastRunInterval: '10 hours',
      },
      {
        name: 'Sonde de surveillance et SLA (Heartbeat)',
        endpointId: endpointMap.notifications,
        cron: '*/10 * * * *',
        eventType: 'system.health.heartbeat',
        payload: { probe: 'ping', target_sla: 99.99, region: 'eu-west-3' },
        isActive: true,
        nextRunInterval: '6 minutes',
        lastRunInterval: '4 minutes',
      },
      {
        name: 'Synchronisation des stocks fournisseurs',
        endpointId: endpointMap.shopify,
        cron: '0 */4 * * *',
        eventType: 'inventory.supplier.sync',
        payload: { provider: 'central_logistics_hub', batch_size: 250 },
        isActive: true,
        nextRunInterval: '2 hours',
        lastRunInterval: '2 hours',
      },
      {
        name: 'Archivage des écritures comptables hebdomadaires',
        endpointId: endpointMap.legacy_erp,
        cron: '0 23 * * 0',
        eventType: 'accounting.fiscal_archive.weekly',
        payload: { format: 'fec_norm_iso', compression: 'gzip' },
        isActive: false, // En pause
        nextRunInterval: '3 days',
        lastRunInterval: '4 days',
      },
    ];

    for (const s of schedulesData) {
      await client.query(
        `INSERT INTO schedules (name, endpoint_id, cron_expression, event_type, payload, is_active, next_run_at, last_run_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW() + INTERVAL '${s.nextRunInterval}', NOW() - INTERVAL '${s.lastRunInterval}', NOW() - INTERVAL '10 days')`,
        [s.name, s.endpointId, s.cron, s.eventType, JSON.stringify(s.payload), s.isActive]
      );
    }

    // 6. Création des Événements et Historique des Tentatives
    console.log('  -> Ingestion des webhooks réalistes et génération de la télémétrie...');

    interface EventSeed {
      endpointKey: string;
      eventType: string;
      payload: any;
      status: 'DELIVERED' | 'PENDING' | 'DEAD_LETTER';
      createdInterval: string;
      deliveredInterval?: string;
      nextRetryInterval?: string;
      attempts: Array<{
        attemptNumber: number;
        status: number;
        latencyMs: number;
        snippet: string;
        error?: string;
        interval: string;
      }>;
    }

    const eventsToSeed: EventSeed[] = [
      // --- Événements LIVRÉS avec succès (DELIVERED) ---
      {
        endpointKey: 'stripe',
        eventType: 'payment_intent.succeeded',
        payload: {
          id: 'pi_3PqzKl2eZvKYlo2C1g9QW8xz',
          object: 'payment_intent',
          amount: 14900,
          currency: 'eur',
          customer: 'cus_Q89kL01x9',
          payment_method: 'pm_card_visa_4242',
          status: 'succeeded',
        },
        status: 'DELIVERED',
        createdInterval: '6 minutes',
        deliveredInterval: '6 minutes',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 38,
            snippet: '{"received": true, "status": "processed", "journal_id": "jrn_98124"}',
            interval: '6 minutes',
          },
        ],
      },
      {
        endpointKey: 'shopify',
        eventType: 'order.fulfilled',
        payload: {
          order_id: 'ord_2026_98711',
          customer_email: 'claire.dubois@wanadoo.fr',
          carrier: 'CHRONOPOST_EXPRESS',
          tracking_number: 'EE987654321FR',
          items: [{ sku: 'MACBOOK-M3-MAX', quantity: 1, price: 3499.0 }],
        },
        status: 'DELIVERED',
        createdInterval: '18 minutes',
        deliveredInterval: '18 minutes',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 65,
            snippet: '{"fulfillment_status": "synced", "eta": "2026-11-09T10:00:00Z"}',
            interval: '18 minutes',
          },
        ],
      },
      {
        endpointKey: 'stripe',
        eventType: 'customer.subscription.created',
        payload: {
          id: 'sub_1PqA89LkdIwHu7ix9',
          customer: 'cus_N99QwKl4',
          plan: { id: 'plan_enterprise_scale', name: 'Enterprise Scale (200k events/mo)', interval: 'month' },
          status: 'active',
        },
        status: 'DELIVERED',
        createdInterval: '32 minutes',
        deliveredInterval: '32 minutes',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 42,
            snippet: '{"provisioned": true, "workspace_quota_updated": true}',
            interval: '32 minutes',
          },
        ],
      },
      {
        endpointKey: 'notifications',
        eventType: 'sms.delivery_success',
        payload: {
          message_id: 'sms_msg_98012487',
          recipient: '+33612345678',
          provider: 'twilio',
          type: '2fa_one_time_passcode',
          dispatched_at: 1794138000,
        },
        status: 'DELIVERED',
        createdInterval: '45 minutes',
        deliveredInterval: '45 minutes',
        attempts: [
          {
            attemptNumber: 1,
            status: 201,
            latencyMs: 110,
            snippet: '{"sid": "SM987654321abcdef", "carrier_ack": "DELIVRD"}',
            interval: '45 minutes',
          },
        ],
      },
      {
        endpointKey: 'stripe',
        eventType: 'invoice.paid',
        payload: {
          id: 'in_1PzL022eZvKYlo2CLm12',
          amount_paid: 29900,
          customer_name: 'Acme Technologies SAS',
          billing_reason: 'subscription_cycle',
          paid_at: 1794137000,
        },
        status: 'DELIVERED',
        createdInterval: '1 hour',
        deliveredInterval: '1 hour',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 51,
            snippet: '{"accounting_entry_id": "acc_entry_8712", "reconciled": true}',
            interval: '1 hour',
          },
        ],
      },
      {
        endpointKey: 'shopify',
        eventType: 'shipment.in_transit',
        payload: {
          shipment_id: 'shp_887123',
          carrier: 'DHL_EXPRESS',
          current_hub: 'Hub Central Roissy CDG',
          status: 'in_transit',
        },
        status: 'DELIVERED',
        createdInterval: '2 hours',
        deliveredInterval: '2 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 74,
            snippet: '{"status": "ok", "last_scan": "CDG_HUB_INBOUND"}',
            interval: '2 hours',
          },
        ],
      },
      {
        endpointKey: 'stripe',
        eventType: 'charge.dispute.created',
        payload: {
          id: 'dp_1PzF542eZvKYlo2C8Klm',
          charge: 'ch_3PzF532eZvKYlo2C1',
          amount: 4500,
          reason: 'fraudulent',
          status: 'warning_needs_response',
        },
        status: 'DELIVERED',
        createdInterval: '3 hours',
        deliveredInterval: '3 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 82,
            snippet: '{"dispute_case_opened": true, "notify_risk_team": true}',
            interval: '3 hours',
          },
        ],
      },
      {
        endpointKey: 'notifications',
        eventType: 'email.transactional_sent',
        payload: {
          template: 'welcome_onboarding',
          recipient: 'dev.lead@startup.io',
          provider: 'resend',
          tags: ['auth', 'welcome'],
        },
        status: 'DELIVERED',
        createdInterval: '4 hours',
        deliveredInterval: '4 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 95,
            snippet: '{"id": "msg_resend_991823", "status": "delivered"}',
            interval: '4 hours',
          },
        ],
      },
      {
        endpointKey: 'shopify',
        eventType: 'order.payment_settled',
        payload: {
          order_id: 'ord_2026_98650',
          currency: 'EUR',
          gross_amount: 1250.0,
          gateway: 'apple_pay',
        },
        status: 'DELIVERED',
        createdInterval: '5 hours',
        deliveredInterval: '5 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 44,
            snippet: '{"order_status": "paid_ready_to_pack"}',
            interval: '5 hours',
          },
        ],
      },
      {
        endpointKey: 'stripe',
        eventType: 'payout.paid',
        payload: {
          id: 'po_1PzD122eZvKYlo2C',
          amount: 4890000,
          destination: 'ba_1PzD112eZvKYlo2C',
          arrival_date: '2026-11-09',
        },
        status: 'DELIVERED',
        createdInterval: '7 hours',
        deliveredInterval: '7 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 36,
            snippet: '{"settlement_batch_registered": true}',
            interval: '7 hours',
          },
        ],
      },
      {
        endpointKey: 'notifications',
        eventType: 'user.mfa_enforced',
        payload: {
          user_id: 'usr_sec_99120',
          action: 'webauthn_passkey_enrolled',
          device: 'Apple YubiKey Bio',
        },
        status: 'DELIVERED',
        createdInterval: '9 hours',
        deliveredInterval: '9 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 49,
            snippet: '{"security_audit_logged": true}',
            interval: '9 hours',
          },
        ],
      },
      {
        endpointKey: 'shopify',
        eventType: 'delivery.package_delivered',
        payload: {
          shipment_id: 'shp_886910',
          signed_by: 'M. LEGRAND',
          drop_location: 'Front Desk Concierge',
        },
        status: 'DELIVERED',
        createdInterval: '11 hours',
        deliveredInterval: '11 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 60,
            snippet: '{"proof_of_delivery_archived": true}',
            interval: '11 hours',
          },
        ],
      },
      {
        endpointKey: 'stripe',
        eventType: 'customer.balance.funded',
        payload: {
          customer: 'cus_K88124b',
          amount: 500000,
          source: 'wire_transfer_swift',
        },
        status: 'DELIVERED',
        createdInterval: '14 hours',
        deliveredInterval: '14 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 40,
            snippet: '{"wallet_balance_credited": true}',
            interval: '14 hours',
          },
        ],
      },
      {
        endpointKey: 'shopify',
        eventType: 'inventory.level_adjusted',
        payload: {
          sku: 'LOGITECH-MX-MASTER-3S',
          location_id: 'loc_lyon_est_02',
          delta: -1,
          remaining_stock: 42,
        },
        status: 'DELIVERED',
        createdInterval: '18 hours',
        deliveredInterval: '18 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 55,
            snippet: '{"wms_sync": "completed"}',
            interval: '18 hours',
          },
        ],
      },
      {
        endpointKey: 'notifications',
        eventType: 'webhook.heartbeat_check',
        payload: {
          status: 'healthy',
          active_workers: 8,
          memory_rss_mb: 184,
        },
        status: 'DELIVERED',
        createdInterval: '22 hours',
        deliveredInterval: '22 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 29,
            snippet: '{"pong": true, "timestamp": 1794100000}',
            interval: '22 hours',
          },
        ],
      },
      {
        endpointKey: 'stripe',
        eventType: 'invoice.payment_succeeded',
        payload: {
          invoice_id: 'inv_annual_corp_001',
          tier: 'enterprise_dedicated',
          amount: 480000,
        },
        status: 'DELIVERED',
        createdInterval: '24 hours',
        deliveredInterval: '24 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 47,
            snippet: '{"billing_cycle_extended": true}',
            interval: '24 hours',
          },
        ],
      },
      {
        endpointKey: 'shopify',
        eventType: 'return.authorized',
        payload: {
          return_id: 'ret_44819',
          order_id: 'ord_2026_98110',
          reason: 'size_exchange',
        },
        status: 'DELIVERED',
        createdInterval: '26 hours',
        deliveredInterval: '26 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 63,
            snippet: '{"prepaid_label_url": "https://shipping.eventops.internal/labels/ret_44819.pdf"}',
            interval: '26 hours',
          },
        ],
      },
      {
        endpointKey: 'stripe',
        eventType: 'payment_intent.created',
        payload: {
          intent: 'pi_3PqInitiateCheckout99',
          customer_ip: '82.64.12.89',
          currency: 'eur',
        },
        status: 'DELIVERED',
        createdInterval: '28 hours',
        deliveredInterval: '28 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 200,
            latencyMs: 34,
            snippet: '{"intent_session_locked": true}',
            interval: '28 hours',
          },
        ],
      },

      // --- Événements EN ATTENTE / RETRY EN COURS (PENDING) ---
      {
        endpointKey: 'shopify',
        eventType: 'parcel.transit_delay',
        payload: {
          tracking_number: 'CH991823771FR',
          delay_reason: 'adverse_weather_conditions',
          original_eta: '2026-11-08',
          revised_eta: '2026-11-10',
        },
        status: 'PENDING',
        createdInterval: '4 minutes',
        nextRetryInterval: '2 minutes',
        attempts: [
          {
            attemptNumber: 1,
            status: 503,
            latencyMs: 142,
            snippet: '{"error": "Service Temporarily Overloaded (WMS Cluster Sync)"}',
            error: 'HTTP 503 Service Unavailable (Backoff exponentiel calculé: +2m)',
            interval: '4 minutes',
          },
        ],
      },
      {
        endpointKey: 'notifications',
        eventType: 'sms.delivery_failed',
        payload: {
          message_id: 'sms_msg_98012499',
          phone_number: '+33700112233',
          telecom_operator: 'Orange France',
          retry_count: 1,
        },
        status: 'PENDING',
        createdInterval: '8 minutes',
        nextRetryInterval: '4 minutes',
        attempts: [
          {
            attemptNumber: 1,
            status: 429,
            latencyMs: 180,
            snippet: '{"error": "Too Many Requests", "retry_after_seconds": 120}',
            error: 'HTTP 429 Rate Limit Exceeded (Attente de décongestion de l opérateur)',
            interval: '8 minutes',
          },
        ],
      },
      {
        endpointKey: 'crm_partner',
        eventType: 'contact.lifecycle_stage_updated',
        payload: {
          lead_id: 'lead_enterprise_banking_09',
          new_stage: 'sales_qualified_lead',
          mrr_potential: 25000,
        },
        status: 'PENDING',
        createdInterval: '12 minutes',
        nextRetryInterval: '5 minutes',
        attempts: [
          {
            attemptNumber: 1,
            status: 504,
            latencyMs: 450,
            snippet: '{"error": "Gateway Timeout CRM Relay"}',
            error: 'HTTP 504 Gateway Timeout (Passerelle partenaire instable)',
            interval: '12 minutes',
          },
        ],
      },
      {
        endpointKey: 'shopify',
        eventType: 'stock.reservation_expired',
        payload: {
          reservation_id: 'res_cart_99104',
          sku: 'IPHONE-16-PRO-MAX',
          quantity: 2,
        },
        status: 'PENDING',
        createdInterval: '15 minutes',
        nextRetryInterval: '1 minute',
        attempts: [
          {
            attemptNumber: 1,
            status: 502,
            latencyMs: 220,
            snippet: '{"error": "Bad Gateway upstream reverse-proxy"}',
            error: 'HTTP 502 Bad Gateway',
            interval: '15 minutes',
          },
        ],
      },

      // --- Événements EN ÉCHEC CRITIQUE / DEAD LETTER QUEUE (DEAD_LETTER) ---
      {
        endpointKey: 'legacy_erp',
        eventType: 'accounting.ledger_entry.post',
        payload: {
          fiscal_year: 2026,
          journal: 'VTE',
          debit_account: '411000',
          credit_account: '706000',
          amount: 89450.0,
          reference: 'FACTURE_GROUPE_NOV_2026',
        },
        status: 'DEAD_LETTER',
        createdInterval: '2 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 500,
            latencyMs: 210,
            snippet: '{"fault": "SAP RFC Connection Pool Exhaustion"}',
            error: 'HTTP 500 Internal Server Error (Échec tentative 1/5)',
            interval: '2 hours',
          },
          {
            attemptNumber: 2,
            status: 500,
            latencyMs: 240,
            snippet: '{"fault": "SAP RFC Connection Pool Exhaustion"}',
            error: 'HTTP 500 Internal Server Error (Échec tentative 2/5)',
            interval: '1 hour 50 minutes',
          },
          {
            attemptNumber: 3,
            status: 503,
            latencyMs: 190,
            snippet: '{"fault": "Service Unavailable - Server Throttling"}',
            error: 'HTTP 503 Service Unavailable (Échec tentative 3/5)',
            interval: '1 hour 30 minutes',
          },
          {
            attemptNumber: 4,
            status: 504,
            latencyMs: 500,
            snippet: '{"fault": "Gateway Timeout on TCP Socket"}',
            error: 'HTTP 504 Gateway Timeout (Échec tentative 4/5)',
            interval: '1 hour',
          },
          {
            attemptNumber: 5,
            status: 500,
            latencyMs: 310,
            snippet: '{"fault": "Database Deadlock on GL_TABLE_2026"}',
            error: 'HTTP 500 Internal Server Error (Épuisement des 5 retries -> Direction DLQ)',
            interval: '35 minutes',
          },
        ],
      },
      {
        endpointKey: 'crm_partner',
        eventType: 'customer.churn_risk_flagged',
        payload: {
          customer_id: 'cus_enterprise_churn_risk',
          health_score: 22,
          signals: ['no_login_30d', 'ticket_unresolved_escalation'],
        },
        status: 'DEAD_LETTER',
        createdInterval: '3 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 404,
            latencyMs: 85,
            snippet: '{"error": "API Route /v2/contacts/webhook has been deprecated"}',
            error: 'HTTP 404 Route Not Found (URL de webhook expirée)',
            interval: '3 hours',
          },
          {
            attemptNumber: 2,
            status: 404,
            latencyMs: 80,
            snippet: '{"error": "API Route /v2/contacts/webhook has been deprecated"}',
            error: 'HTTP 404 Route Not Found (Tentative 2/3)',
            interval: '2 hours 40 minutes',
          },
          {
            attemptNumber: 3,
            status: 404,
            latencyMs: 78,
            snippet: '{"error": "API Route /v2/contacts/webhook has been deprecated"}',
            error: 'HTTP 404 Route Not Found (Abandon -> DLQ)',
            interval: '2 hours',
          },
        ],
      },
      {
        endpointKey: 'legacy_erp',
        eventType: 'tax.vat_declaration.submit',
        payload: {
          country_code: 'FR',
          vat_period: '2026-Q3',
          total_vat_collected: 184500.0,
          deductible_vat: 92100.0,
        },
        status: 'DEAD_LETTER',
        createdInterval: '4 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 503,
            latencyMs: 290,
            snippet: '{"error": "SAP Core Offline for Maintenance"}',
            error: 'HTTP 503 Service Unavailable',
            interval: '4 hours',
          },
          {
            attemptNumber: 2,
            status: 503,
            latencyMs: 310,
            snippet: '{"error": "SAP Core Offline for Maintenance"}',
            error: 'HTTP 503 Service Unavailable',
            interval: '3 hours 30 minutes',
          },
          {
            attemptNumber: 3,
            status: 503,
            latencyMs: 280,
            snippet: '{"error": "SAP Core Offline for Maintenance"}',
            error: 'HTTP 503 Service Unavailable (Échec définitif)',
            interval: '3 hours',
          },
        ],
      },
      {
        endpointKey: 'legacy_erp',
        eventType: 'payroll.social_charges.dispatch',
        payload: {
          period: '2026-10',
          headcount: 142,
          total_urssaf: 312000.0,
        },
        status: 'DEAD_LETTER',
        createdInterval: '5 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 500,
            latencyMs: 250,
            snippet: '{"error": "Schema validation failed on legacy SOAP bridge"}',
            error: 'HTTP 500 Internal Error (Incompatibilité schéma)',
            interval: '5 hours',
          },
          {
            attemptNumber: 2,
            status: 500,
            latencyMs: 260,
            snippet: '{"error": "Schema validation failed on legacy SOAP bridge"}',
            error: 'HTTP 500 Internal Error (Tentative 2/3)',
            interval: '4 hours 30 minutes',
          },
          {
            attemptNumber: 3,
            status: 500,
            latencyMs: 240,
            snippet: '{"error": "Schema validation failed on legacy SOAP bridge"}',
            error: 'HTTP 500 Internal Error (Rejet définitif)',
            interval: '4 hours',
          },
        ],
      },
      {
        endpointKey: 'crm_partner',
        eventType: 'partner.sponsorship_tier_promoted',
        payload: {
          partner_name: 'Cloud Infrastructure Global SAS',
          tier: 'PLATINUM_TIER',
          allocated_credits: 50000,
        },
        status: 'DEAD_LETTER',
        createdInterval: '6 hours',
        attempts: [
          {
            attemptNumber: 1,
            status: 500,
            latencyMs: 320,
            snippet: '{"error": "SSL Handshake Failed with upstream partner CA"}',
            error: 'HTTP 500 Handshake Error',
            interval: '6 hours',
          },
          {
            attemptNumber: 2,
            status: 500,
            latencyMs: 310,
            snippet: '{"error": "SSL Handshake Failed with upstream partner CA"}',
            error: 'HTTP 500 Handshake Error (Tentative 2/3)',
            interval: '5 hours 20 minutes',
          },
          {
            attemptNumber: 3,
            status: 500,
            latencyMs: 300,
            snippet: '{"error": "SSL Handshake Failed with upstream partner CA"}',
            error: 'HTTP 500 Handshake Error (Vers la DLQ)',
            interval: '4 hours 40 minutes',
          },
        ],
      },
    ];

    for (const ev of eventsToSeed) {
      const epId = endpointMap[ev.endpointKey];
      const idempotencyKey = 'idem_' + crypto.randomUUID();

      let deliveredAtSql = 'NULL';
      if (ev.status === 'DELIVERED' && ev.deliveredInterval) {
        deliveredAtSql = `NOW() - INTERVAL '${ev.deliveredInterval}'`;
      }

      let nextRetryAtSql = 'NOW()';
      if (ev.status === 'PENDING' && ev.nextRetryInterval) {
        nextRetryAtSql = `NOW() + INTERVAL '${ev.nextRetryInterval}'`;
      }

      const evRes = await client.query(
        `INSERT INTO events (
          endpoint_id, idempotency_key, event_type, payload, headers,
          status, attempts_count, max_retries, delivered_at, next_retry_at,
          created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, '{"content-type": "application/json", "user-agent": "EventOps-Delivery-Engine/1.0"}',
          $5, $6, 5, ${deliveredAtSql}, ${nextRetryAtSql},
          NOW() - INTERVAL '${ev.createdInterval}', NOW() - INTERVAL '${ev.createdInterval}'
        ) RETURNING id`,
        [epId, idempotencyKey, ev.eventType, JSON.stringify(ev.payload), ev.status, ev.attempts.length]
      );
      const eventId = evRes.rows[0].id;

      // Insertion des tentatives d'expédition pour chaque événement
      for (const att of ev.attempts) {
        await client.query(
          `INSERT INTO delivery_attempts (
            event_id, endpoint_id, attempt_number, response_status,
            response_headers, response_body_snippet, error_message, latency_ms,
            created_at, attempted_at
          ) VALUES (
            $1, $2, $3, $4,
            '{"content-type": "application/json; charset=utf-8", "server": "envoy/1.28.0"}',
            $5, $6, $7,
            NOW() - INTERVAL '${att.interval}', NOW() - INTERVAL '${att.interval}'
          )`,
          [
            eventId,
            epId,
            att.attemptNumber,
            att.status,
            att.snippet,
            att.error || null,
            att.latencyMs,
          ]
        );
      }
    }

    // 7. Enregistrement d'actions complètes dans la piste d'audit
    console.log('  -> Consignation de l historique dans la piste d audit...');
    const auditEntries = [
      {
        userId: adminId,
        action: 'USER_LOGIN',
        type: 'user',
        targetId: adminId,
        details: { method: 'password', ip: '127.0.0.1', session: 'HttpOnly' },
        interval: '12 minutes',
      },
      {
        userId: adminId,
        action: 'CIRCUIT_BREAKER_TRIPPED',
        type: 'endpoint',
        targetId: endpointMap.legacy_erp,
        details: { endpoint: 'ERP Comptabilité SAP/Sage', reason: '5_consecutive_failures', state: 'OPEN' },
        interval: '35 minutes',
      },
      {
        userId: operatorId,
        action: 'USER_LOGIN',
        type: 'user',
        targetId: operatorId,
        details: { method: 'password', ip: '192.168.1.42', session: 'HttpOnly' },
        interval: '2 hours',
      },
      {
        userId: adminId,
        action: 'API_KEY_REVOKED',
        type: 'api_key',
        targetId: 'Pipeline d Ingestion Data Analytics (Staging)',
        details: { reason: 'Sécurité: rotation périodique des accès staging' },
        interval: '18 days',
      },
      {
        userId: adminId,
        action: 'ENDPOINT_CREATED',
        type: 'endpoint',
        targetId: endpointMap.stripe,
        details: { name: 'Stripe Gateway (Paiements & Abonnements)', url: 'https://billing.eventops.internal/api/v1/webhooks/stripe' },
        interval: '20 days',
      },
      {
        userId: adminId,
        action: 'SCHEDULE_CREATED',
        type: 'schedule',
        targetId: 'Rapprochement bancaire nocturne',
        details: { cron: '0 2 * * *', target_endpoint: 'Stripe Gateway' },
        interval: '10 days',
      },
      {
        userId: adminId,
        action: 'USER_CREATED',
        type: 'user',
        targetId: operatorId,
        details: { email: 'sarah.ops@eventops.local', role: 'OPERATOR' },
        interval: '15 days',
      },
    ];

    for (const a of auditEntries) {
      await client.query(
        `INSERT INTO audit_logs (user_id, action, target_type, target_id, details, ip_address, user_agent, created_at)
         VALUES ($1, $2, $3, $4, $5, '127.0.0.1', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) EventOps-Console', NOW() - INTERVAL '${a.interval}')`,
        [a.userId, a.action, a.type, a.targetId, JSON.stringify(a.details)]
      );
    }

    await client.query('COMMIT');
    console.log('✅ Base de données réinitialisée et peuplée avec succès !');
    console.log('   - 3 Utilisateurs (Admin, Opérateur L2, Auditeur VIEWER)');
    console.log('   - 5 Destinations (Stripe, Shopify, Notifications, ERP SAP [OPEN], CRM Partenaire [HALF_OPEN])');
    console.log('   - 4 Clés d API M2M (dont 1 révoquée pour démonstration)');
    console.log('   - 4 Planifications Cron (dont 1 en pause)');
    console.log(`   - ${eventsToSeed.length} Événements réels répartis sur 24h :`);
    console.log('     * 18 Livrés (DELIVERED) avec latences réelles');
    console.log('     * 4 En cours de retry avec backoff (PENDING)');
    console.log('     * 5 En échec critique consultables dans la DLQ (DEAD_LETTER)');
    console.log(`   - ${eventsToSeed.reduce((acc, ev) => acc + ev.attempts.length, 0)} Tentatives d expédition historisées`);
    console.log('   - 7 Événements de traçabilité dans la piste d audit');
    console.log(`\nConnexion (mot de passe commun aux trois comptes) : admin@eventops.local / ${demoPassword}`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Erreur lors du peuplement de la base :', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seedDemoData();

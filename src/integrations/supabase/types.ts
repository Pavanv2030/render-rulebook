export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      account_inventory: {
        Row: {
          account_type: string
          allocated_at: string | null
          country: string
          created_at: string
          file_name: string
          file_path: string
          id: string
          order_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_type?: string
          allocated_at?: string | null
          country?: string
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          order_id?: string | null
          status?: string
        }
        Update: {
          account_type?: string
          allocated_at?: string | null
          country?: string
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          order_id?: string | null
          status?: string
        }
        Relationships: []
      }
      account_submissions: {
        Row: {
          country_code: string
          created_at: string
          credited_at: string | null
          exported: boolean
          id: string
          notes: string | null
          phone_number: string
          price_inr: number
          price_usdt: number
          seller_telegram_id: string
          seller_username: string | null
          service: string
          session_string: string | null
          status: string
          tdata: Json | null
        }
        ComputedFields: never
        Insert: {
          country_code: string
          created_at?: string
          credited_at?: string | null
          exported?: boolean
          id?: string
          notes?: string | null
          phone_number: string
          price_inr?: number
          price_usdt?: number
          seller_telegram_id: string
          seller_username?: string | null
          service?: string
          session_string?: string | null
          status?: string
          tdata?: Json | null
        }
        Update: {
          country_code?: string
          created_at?: string
          credited_at?: string | null
          exported?: boolean
          id?: string
          notes?: string | null
          phone_number?: string
          price_inr?: number
          price_usdt?: number
          seller_telegram_id?: string
          seller_username?: string | null
          service?: string
          session_string?: string | null
          status?: string
          tdata?: Json | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      conversation_states: {
        Row: {
          chat_id: string
          id: string
          pending_order_id: string | null
          selected_country: string | null
          selected_quantity: number | null
          selected_type: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          id?: string
          pending_order_id?: string | null
          selected_country?: string | null
          selected_quantity?: number | null
          selected_type?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          chat_id?: string
          id?: string
          pending_order_id?: string | null
          selected_country?: string | null
          selected_quantity?: number | null
          selected_type?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      country_pricing: {
        Row: {
          aged_price: number
          aged_price_usdt: number
          country_code: string
          country_name: string
          flag: string
          id: string
          regular_price: number
          regular_price_usdt: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aged_price?: number
          aged_price_usdt?: number
          country_code: string
          country_name: string
          flag?: string
          id?: string
          regular_price?: number
          regular_price_usdt?: number
          updated_at?: string
        }
        Update: {
          aged_price?: number
          aged_price_usdt?: number
          country_code?: string
          country_name?: string
          flag?: string
          id?: string
          regular_price?: number
          regular_price_usdt?: number
          updated_at?: string
        }
        Relationships: []
      }
      crypto_wallets: {
        Row: {
          coin_name: string
          coin_symbol: string
          created_at: string
          id: string
          is_active: boolean
          network: string
          updated_at: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          coin_name: string
          coin_symbol: string
          created_at?: string
          id?: string
          is_active?: boolean
          network?: string
          updated_at?: string
          wallet_address: string
        }
        Update: {
          coin_name?: string
          coin_symbol?: string
          created_at?: string
          id?: string
          is_active?: boolean
          network?: string
          updated_at?: string
          wallet_address?: string
        }
        Relationships: []
      }
      customer_admin_notes: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          note: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          note?: string
        }
        Relationships: []
      }
      customer_issues: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          kind: string
          note: string
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          kind: string
          note: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          kind?: string
          note?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: []
      }
      customer_wallets: {
        Row: {
          balance_inr: number
          balance_usdt: number
          id: string
          telegram_id: string
          total_earned: number
          total_earned_usdt: number
          total_withdrawn: number
          total_withdrawn_usdt: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance_inr?: number
          balance_usdt?: number
          id?: string
          telegram_id: string
          total_earned?: number
          total_earned_usdt?: number
          total_withdrawn?: number
          total_withdrawn_usdt?: number
          updated_at?: string
        }
        Update: {
          balance_inr?: number
          balance_usdt?: number
          id?: string
          telegram_id?: string
          total_earned?: number
          total_earned_usdt?: number
          total_withdrawn?: number
          total_withdrawn_usdt?: number
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          country: string | null
          created_at: string
          customer_code: string
          first_name: string | null
          id: string
          is_blocked: boolean
          preferred_language: string
          referral_code: string | null
          referred_by: string | null
          telegram_id: string
          total_orders: number | null
          total_spent: number | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          customer_code?: string
          first_name?: string | null
          id?: string
          is_blocked?: boolean
          preferred_language?: string
          referral_code?: string | null
          referred_by?: string | null
          telegram_id: string
          total_orders?: number | null
          total_spent?: number | null
          username?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          customer_code?: string
          first_name?: string | null
          id?: string
          is_blocked?: boolean
          preferred_language?: string
          referral_code?: string | null
          referred_by?: string | null
          telegram_id?: string
          total_orders?: number | null
          total_spent?: number | null
          username?: string | null
        }
        Relationships: []
      }
      internal_secrets: {
        Row: {
          created_at: string
          name: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
          value: string
        }
        Update: {
          created_at?: string
          name?: string
          value?: string
        }
        Relationships: []
      }
      lifecycle_campaigns: {
        Row: {
          audience: string | null
          cooldown_days: number
          created_at: string
          delay_minutes: number
          enabled: boolean
          key: string
          kind: string
          schedule_type: string | null
          start_at: string | null
          template_body: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string | null
          cooldown_days?: number
          created_at?: string
          delay_minutes?: number
          enabled?: boolean
          key: string
          kind?: string
          schedule_type?: string | null
          start_at?: string | null
          template_body?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string | null
          cooldown_days?: number
          created_at?: string
          delay_minutes?: number
          enabled?: boolean
          key?: string
          kind?: string
          schedule_type?: string | null
          start_at?: string | null
          template_body?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      lifecycle_runs: {
        Row: {
          campaign_key: string
          completed_at: string | null
          id: string
          mode: string
          started_at: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          campaign_key: string
          completed_at?: string | null
          id?: string
          mode?: string
          started_at?: string
          summary?: NonNullable<Json>
        }
        Update: {
          campaign_key?: string
          completed_at?: string | null
          id?: string
          mode?: string
          started_at?: string
          summary?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "lifecycle_runs_campaign_key_fkey"
            columns: ["campaign_key"]
            isOneToOne: false
            referencedRelation: "lifecycle_campaigns"
            referencedColumns: ["key"]
          },
        ]
      }
      login_requests: {
        Row: {
          created_at: string
          customer_chat_id: string
          id: string
          inventory_id: string | null
          order_id: string
          otp_code: string | null
          phone_number: string
          resolved_at: string | null
          status: string
          twofa_code: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_chat_id: string
          id?: string
          inventory_id?: string | null
          order_id: string
          otp_code?: string | null
          phone_number: string
          resolved_at?: string | null
          status?: string
          twofa_code?: string | null
        }
        Update: {
          created_at?: string
          customer_chat_id?: string
          id?: string
          inventory_id?: string | null
          order_id?: string
          otp_code?: string | null
          phone_number?: string
          resolved_at?: string | null
          status?: string
          twofa_code?: string | null
        }
        Relationships: []
      }
      marketing_audit: {
        Row: {
          action: string
          created_at: string
          detail: NonNullable<Json>
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          detail: NonNullable<Json>
          id?: string
        }
        Update: {
          action?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
        }
        Relationships: []
      }
      marketing_clicks: {
        Row: {
          action: string
          clicked_at: string
          id: string
          message_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          clicked_at?: string
          id?: string
          message_id: string
        }
        Update: {
          action?: string
          clicked_at?: string
          id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_clicks_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "marketing_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_interests: {
        Row: {
          account_type: string
          chat_id: string
          country: string
          episode_at: string
          id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          account_type: string
          chat_id: string
          country: string
          episode_at?: string
          id?: string
          viewed_at?: string
        }
        Update: {
          account_type?: string
          chat_id?: string
          country?: string
          episode_at?: string
          id?: string
          viewed_at?: string
        }
        Relationships: []
      }
      marketing_messages: {
        Row: {
          account_type: string | null
          arm: string
          attribution_hours: number
          audience: string | null
          campaign_key: string | null
          category: string
          chat_id: string
          country: string | null
          created_at: string
          due_at: string | null
          event_key: string | null
          id: string
          idempotency_key: string
          provider_message_id: string | null
          reference_order: string | null
          restock_id: string | null
          run_id: string | null
          sent_at: string | null
          status: string
          suppression_reason: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: string | null
          arm?: string
          attribution_hours?: number
          audience?: string | null
          campaign_key?: string | null
          category: string
          chat_id: string
          country?: string | null
          created_at?: string
          due_at?: string | null
          event_key?: string | null
          id?: string
          idempotency_key: string
          provider_message_id?: string | null
          reference_order?: string | null
          restock_id?: string | null
          run_id?: string | null
          sent_at?: string | null
          status?: string
          suppression_reason?: string | null
        }
        Update: {
          account_type?: string | null
          arm?: string
          attribution_hours?: number
          audience?: string | null
          campaign_key?: string | null
          category?: string
          chat_id?: string
          country?: string | null
          created_at?: string
          due_at?: string | null
          event_key?: string | null
          id?: string
          idempotency_key?: string
          provider_message_id?: string | null
          reference_order?: string | null
          restock_id?: string | null
          run_id?: string | null
          sent_at?: string | null
          status?: string
          suppression_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_messages_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "lifecycle_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_preferences: {
        Row: {
          chat_id: string
          paused: boolean
          updated_at: string
          weekly_digest: boolean
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          paused?: boolean
          updated_at?: string
          weekly_digest?: boolean
        }
        Update: {
          chat_id?: string
          paused?: boolean
          updated_at?: string
          weekly_digest?: boolean
        }
        Relationships: []
      }
      marketing_scheduler_state: {
        Row: {
          claim: string | null
          id: number
          last_finished_at: string | null
          last_started_at: string | null
          last_summary: Json | null
          lease_until: string | null
        }
        ComputedFields: never
        Insert: {
          claim?: string | null
          id?: number
          last_finished_at?: string | null
          last_started_at?: string | null
          last_summary?: Json | null
          lease_until?: string | null
        }
        Update: {
          claim?: string | null
          id?: number
          last_finished_at?: string | null
          last_started_at?: string | null
          last_summary?: Json | null
          lease_until?: string | null
        }
        Relationships: []
      }
      marketing_settings: {
        Row: {
          daily_broadcast_enabled: boolean
          daily_cap: number
          holdout_percent: number
          id: number
          interval_max_days: number
          interval_min_days: number
          quiet_end_hour: number
          quiet_start_hour: number
          restock_alerts_enabled: boolean
          updated_at: string
          viewed_window_hours: number
          vip_lead_seconds: number
          weekly_cap: number
        }
        ComputedFields: never
        Insert: {
          daily_broadcast_enabled?: boolean
          daily_cap?: number
          holdout_percent?: number
          id?: number
          interval_max_days?: number
          interval_min_days?: number
          quiet_end_hour?: number
          quiet_start_hour?: number
          restock_alerts_enabled?: boolean
          updated_at?: string
          viewed_window_hours?: number
          vip_lead_seconds?: number
          weekly_cap?: number
        }
        Update: {
          daily_broadcast_enabled?: boolean
          daily_cap?: number
          holdout_percent?: number
          id?: number
          interval_max_days?: number
          interval_min_days?: number
          quiet_end_hour?: number
          quiet_start_hour?: number
          restock_alerts_enabled?: boolean
          updated_at?: string
          viewed_window_hours?: number
          vip_lead_seconds?: number
          weekly_cap?: number
        }
        Relationships: []
      }
      marketing_views: {
        Row: {
          account_type: string
          chat_id: string
          country: string
          id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          account_type: string
          chat_id: string
          country: string
          id?: string
          viewed_at?: string
        }
        Update: {
          account_type?: string
          chat_id?: string
          country?: string
          id?: string
          viewed_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          account_type: string
          amount: number
          country: string
          created_at: string
          currency: string
          customer_id: string
          delivered_at: string | null
          delivery_claim: string | null
          delivery_file_path: string | null
          delivery_state: string | null
          id: string
          order_id: string
          payment_method: string | null
          quantity: number
          referral_code: string | null
          status: string
          transaction_id: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: string
          amount: number
          country: string
          created_at?: string
          currency: string
          customer_id: string
          delivered_at?: string | null
          delivery_claim?: string | null
          delivery_file_path?: string | null
          delivery_state?: string | null
          id?: string
          order_id: string
          payment_method?: string | null
          quantity: number
          referral_code?: string | null
          status?: string
          transaction_id?: string | null
          username?: string | null
        }
        Update: {
          account_type?: string
          amount?: number
          country?: string
          created_at?: string
          currency?: string
          customer_id?: string
          delivered_at?: string | null
          delivery_claim?: string | null
          delivery_file_path?: string | null
          delivery_state?: string | null
          id?: string
          order_id?: string
          payment_method?: string | null
          quantity?: number
          referral_code?: string | null
          status?: string
          transaction_id?: string | null
          username?: string | null
        }
        Relationships: []
      }
      razorpay_payment_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          message: string | null
          outcome: string
          payment_id: string | null
          provider_id: string | null
          reference_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          message?: string | null
          outcome?: string
          payment_id?: string | null
          provider_id?: string | null
          reference_id?: string | null
          source?: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          message?: string | null
          outcome?: string
          payment_id?: string | null
          provider_id?: string | null
          reference_id?: string | null
          source?: string
        }
        Relationships: []
      }
      razorpay_payments: {
        Row: {
          amount: number
          chat_id: string
          created_at: string
          currency: string
          expires_at: string | null
          last_checked_at: string | null
          paid_at: string | null
          provider_status: string | null
          purpose: string
          razorpay_order_id: string
          razorpay_payment_id: string | null
          reference_id: string | null
          status: string
          telegram_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          chat_id: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          last_checked_at?: string | null
          paid_at?: string | null
          provider_status?: string | null
          purpose: string
          razorpay_order_id: string
          razorpay_payment_id?: string | null
          reference_id?: string | null
          status?: string
          telegram_id: string
        }
        Update: {
          amount?: number
          chat_id?: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          last_checked_at?: string | null
          paid_at?: string | null
          provider_status?: string | null
          purpose?: string
          razorpay_order_id?: string
          razorpay_payment_id?: string | null
          reference_id?: string | null
          status?: string
          telegram_id?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          commission: number | null
          created_at: string
          id: string
          order_id: string | null
          referred_telegram_id: string
          referrer_telegram_id: string
        }
        ComputedFields: never
        Insert: {
          commission?: number | null
          created_at?: string
          id?: string
          order_id?: string | null
          referred_telegram_id: string
          referrer_telegram_id: string
        }
        Update: {
          commission?: number | null
          created_at?: string
          id?: string
          order_id?: string | null
          referred_telegram_id?: string
          referrer_telegram_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["order_id"]
          },
        ]
      }
      restock_events: {
        Row: {
          account_type: string
          country: string
          id: string
          processed_at: string | null
          qty_added: number
          summary: Json | null
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          account_type: string
          country: string
          id?: string
          processed_at?: string | null
          qty_added?: number
          summary?: Json | null
          uploaded_at?: string
        }
        Update: {
          account_type?: string
          country?: string
          id?: string
          processed_at?: string | null
          qty_added?: number
          summary?: Json | null
          uploaded_at?: string
        }
        Relationships: []
      }
      sell_pricing: {
        Row: {
          country_code: string
          country_name: string
          created_at: string
          flag: string
          id: string
          is_active: boolean
          price_inr: number
          price_usdt: number
          service: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_code: string
          country_name: string
          created_at?: string
          flag?: string
          id?: string
          is_active?: boolean
          price_inr?: number
          price_usdt?: number
          service?: string
          updated_at?: string
        }
        Update: {
          country_code?: string
          country_name?: string
          created_at?: string
          flag?: string
          id?: string
          is_active?: boolean
          price_inr?: number
          price_usdt?: number
          service?: string
          updated_at?: string
        }
        Relationships: []
      }
      sell_sessions: {
        Row: {
          chat_id: string
          country_code: string | null
          id: string
          mtproto_session: string | null
          phone_code_hash: string | null
          phone_number: string | null
          service: string | null
          state: string
          updated_at: string
          withdrawal_method: string | null
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          country_code?: string | null
          id?: string
          mtproto_session?: string | null
          phone_code_hash?: string | null
          phone_number?: string | null
          service?: string | null
          state?: string
          updated_at?: string
          withdrawal_method?: string | null
        }
        Update: {
          chat_id?: string
          country_code?: string | null
          id?: string
          mtproto_session?: string | null
          phone_code_hash?: string | null
          phone_number?: string | null
          service?: string | null
          state?: string
          updated_at?: string
          withdrawal_method?: string | null
        }
        Relationships: []
      }
      sell_settings: {
        Row: {
          id: number
          min_topup_inr: number
          min_topup_usdt: number
          min_withdrawal_inr: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          min_topup_inr?: number
          min_topup_usdt?: number
          min_withdrawal_inr?: number
          updated_at?: string
        }
        Update: {
          id?: number
          min_topup_inr?: number
          min_topup_usdt?: number
          min_withdrawal_inr?: number
          updated_at?: string
        }
        Relationships: []
      }
      stock_alerts: {
        Row: {
          account_type: string
          chat_id: string
          country: string
          created_at: string
          id: string
          notified: boolean
        }
        ComputedFields: never
        Insert: {
          account_type?: string
          chat_id: string
          country: string
          created_at?: string
          id?: string
          notified?: boolean
        }
        Update: {
          account_type?: string
          chat_id?: string
          country?: string
          created_at?: string
          id?: string
          notified?: boolean
        }
        Relationships: []
      }
      stock_planning_rules: {
        Row: {
          account_type: string
          country: string
          low_stock_threshold: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_type: string
          country: string
          low_stock_threshold?: number
          updated_at?: string
        }
        Update: {
          account_type?: string
          country?: string
          low_stock_threshold?: number
          updated_at?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          sender: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          sender?: string
          session_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          sender?: string
          session_id?: string
        }
        Relationships: []
      }
      upi_wallets: {
        Row: {
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          qr_image_path: string | null
          updated_at: string
          upi_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          qr_image_path?: string | null
          updated_at?: string
          upi_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          qr_image_path?: string | null
          updated_at?: string
          upi_id?: string
        }
        Relationships: []
      }
      wallet_topup_requests: {
        Row: {
          admin_notes: string | null
          amount: number
          created_at: string
          currency: string
          id: string
          payment_method: string
          proof_image_path: string | null
          proof_text: string | null
          resolved_at: string | null
          source: string
          status: string
          telegram_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount: number
          created_at?: string
          currency: string
          id?: string
          payment_method: string
          proof_image_path?: string | null
          proof_text?: string | null
          resolved_at?: string | null
          source?: string
          status?: string
          telegram_id: string
          username?: string | null
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          payment_method?: string
          proof_image_path?: string | null
          proof_text?: string | null
          resolved_at?: string | null
          source?: string
          status?: string
          telegram_id?: string
          username?: string | null
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          note: string | null
          reference_id: string | null
          telegram_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency: string
          id?: string
          note?: string | null
          reference_id?: string | null
          telegram_id: string
          type: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          note?: string | null
          reference_id?: string | null
          telegram_id?: string
          type?: string
        }
        Relationships: []
      }
      withdrawal_requests: {
        Row: {
          admin_notes: string | null
          amount_inr: number
          created_at: string
          id: string
          ledger_hold: boolean
          method: string
          payout_address: string
          resolved_at: string | null
          status: string
          telegram_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount_inr: number
          created_at?: string
          id?: string
          ledger_hold?: boolean
          method: string
          payout_address: string
          resolved_at?: string | null
          status?: string
          telegram_id: string
        }
        Update: {
          admin_notes?: string | null
          amount_inr?: number
          created_at?: string
          id?: string
          ledger_hold?: boolean
          method?: string
          payout_address?: string
          resolved_at?: string | null
          status?: string
          telegram_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_wallet_balance: {
        Args: {
          _currency: string
          _delta: number
          _note?: string
          _reference_id?: string
          _telegram_id: string
          _type: string
        }
        Returns: Json
      }
      claim_campaign_message: {
        Args: {
          _arm: string
          _audience: string
          _category: string
          _chat_id: string
          _country: string
          _due: string
          _hours: number
          _key: string
          _reason: string
          _reference: string
          _restock_id: string
          _run_id: string
          _service?: boolean
          _status: string
          _type: string
        }
        Returns: Json
      }
      claim_marketing_scheduler: { Args: { _claim: string }; Returns: boolean }
      credit_seller_submission: {
        Args: {
          _chat_id: string
          _country: string
          _encrypted_session: string
          _phone: string
          _service: string
          _username: string
        }
        Returns: Json
      }
      finalize_order_delivery: {
        Args: { _claim: string; _order_id: string; _path: string }
        Returns: boolean
      }
      generate_customer_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_public_stock: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_type: string
          available: number
          country: string
        }[]
      }
      get_razorpay_admin_report: {
        Args: {
          _from?: string
          _page?: number
          _purpose?: string
          _search?: string
          _status?: string
          _to?: string
        }
        Returns: Json
      }
      pay_order_from_wallet: {
        Args: { _customer_id: string; _order_id: string }
        Returns: Json
      }
      reject_seller_submission: {
        Args: { _id: string; _reason: string }
        Returns: Json
      }
      release_prepared_inventory: {
        Args: { _claim: string; _order_id: string }
        Returns: boolean
      }
      release_rejected_delivery: {
        Args: { _claim: string; _order_id: string }
        Returns: boolean
      }
      request_seller_withdrawal: {
        Args: {
          _address: string
          _amount: number
          _chat_id: string
          _method: string
        }
        Returns: Json
      }
      reserve_order_inventory: {
        Args: { _claim: string; _order_id: string }
        Returns: Json
      }
      resolve_seller_withdrawal: {
        Args: { _id: string; _paid: boolean }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

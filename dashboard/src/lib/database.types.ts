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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_events: {
        Row: {
          action: string
          actor_kind: string
          actor_user_id: string | null
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_kind: string
          actor_user_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: never
          workspace_id: string
        }
        Update: {
          action?: string
          actor_kind?: string
          actor_user_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: never
          workspace_id?: string
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          phone?: string | null
        }
        Relationships: []
      }
      memberships: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      message_log: {
        Row: {
          body: string | null
          created_at: string
          delivery_status: string
          direction: string
          id: string
          kind: string
          provider_message_id: string | null
          tenant_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          delivery_status?: string
          direction: string
          id?: string
          kind: string
          provider_message_id?: string | null
          tenant_id?: string | null
          workspace_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          delivery_status?: string
          direction?: string
          id?: string
          kind?: string
          provider_message_id?: string | null
          tenant_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_log_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_log_workspace_id_tenant_id_fkey"
            columns: ["workspace_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          read_at: string | null
          related_rent_due_id: string | null
          related_submission_id: string | null
          related_tenant_id: string | null
          whatsapp_status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          read_at?: string | null
          related_rent_due_id?: string | null
          related_submission_id?: string | null
          related_tenant_id?: string | null
          whatsapp_status?: string
          workspace_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          read_at?: string | null
          related_rent_due_id?: string | null
          related_submission_id?: string | null
          related_tenant_id?: string | null
          whatsapp_status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_confirmations: {
        Row: {
          amount_minor: number
          confirmed_at: string
          confirmed_by: string | null
          id: string
          method: string
          rent_due_id: string
          source_reference: string | null
          submission_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          confirmed_at?: string
          confirmed_by?: string | null
          id?: string
          method: string
          rent_due_id: string
          source_reference?: string | null
          submission_id?: string | null
          workspace_id: string
        }
        Update: {
          amount_minor?: number
          confirmed_at?: string
          confirmed_by?: string | null
          id?: string
          method?: string
          rent_due_id?: string
          source_reference?: string | null
          submission_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_confirmations_workspace_id_rent_due_id_fkey"
            columns: ["workspace_id", "rent_due_id"]
            isOneToOne: false
            referencedRelation: "rent_dues"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "payment_confirmations_workspace_id_submission_id_fkey"
            columns: ["workspace_id", "submission_id"]
            isOneToOne: false
            referencedRelation: "payment_submissions"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      payment_submissions: {
        Row: {
          created_at: string
          duplicate_of_submission_id: string | null
          extracted_amount_minor: number | null
          extracted_paid_at: string | null
          extracted_payer_app: string | null
          extracted_reference: string | null
          extraction_confidence: number | null
          extraction_error: string | null
          extraction_raw: Json | null
          id: string
          provider_message_id: string
          rent_due_id: string | null
          resend_count: number
          review_reason: string | null
          status: string
          storage_path: string | null
          tenant_id: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duplicate_of_submission_id?: string | null
          extracted_amount_minor?: number | null
          extracted_paid_at?: string | null
          extracted_payer_app?: string | null
          extracted_reference?: string | null
          extraction_confidence?: number | null
          extraction_error?: string | null
          extraction_raw?: Json | null
          id?: string
          provider_message_id: string
          rent_due_id?: string | null
          resend_count?: number
          review_reason?: string | null
          status?: string
          storage_path?: string | null
          tenant_id: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          duplicate_of_submission_id?: string | null
          extracted_amount_minor?: number | null
          extracted_paid_at?: string | null
          extracted_payer_app?: string | null
          extracted_reference?: string | null
          extraction_confidence?: number | null
          extraction_error?: string | null
          extraction_raw?: Json | null
          id?: string
          provider_message_id?: string
          rent_due_id?: string | null
          resend_count?: number
          review_reason?: string | null
          status?: string
          storage_path?: string | null
          tenant_id?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_submissions_workspace_id_duplicate_of_submission_i_fkey"
            columns: ["workspace_id", "duplicate_of_submission_id"]
            isOneToOne: false
            referencedRelation: "payment_submissions"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "payment_submissions_workspace_id_rent_due_id_fkey"
            columns: ["workspace_id", "rent_due_id"]
            isOneToOne: false
            referencedRelation: "rent_dues"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "payment_submissions_workspace_id_tenant_id_fkey"
            columns: ["workspace_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      platform_operators: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reminder_events: {
        Row: {
          attempts: number
          created_at: string
          error: string | null
          id: string
          kind: string
          provider_message_id: string | null
          rent_due_id: string
          slot_key: string
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          provider_message_id?: string | null
          rent_due_id: string
          slot_key: string
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          provider_message_id?: string | null
          rent_due_id?: string
          slot_key?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_events_workspace_id_rent_due_id_fkey"
            columns: ["workspace_id", "rent_due_id"]
            isOneToOne: false
            referencedRelation: "rent_dues"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      rent_dues: {
        Row: {
          amount_minor: number
          created_at: string
          due_date: string
          grace_alert_sent_at: string | null
          id: string
          period_end: string
          period_start: string
          status: string
          tenant_id: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          due_date: string
          grace_alert_sent_at?: string | null
          id?: string
          period_end: string
          period_start: string
          status?: string
          tenant_id: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          due_date?: string
          grace_alert_sent_at?: string | null
          id?: string
          period_end?: string
          period_start?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rent_dues_workspace_id_tenant_id_fkey"
            columns: ["workspace_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          active_tenant_limit: number
          created_at: string
          id: string
          key: string
          monthly_price_minor: number | null
          name: string
        }
        ComputedFields: never
        Insert: {
          active_tenant_limit: number
          created_at?: string
          id?: string
          key: string
          monthly_price_minor?: number | null
          name: string
        }
        Update: {
          active_tenant_limit?: number
          created_at?: string
          id?: string
          key?: string
          monthly_price_minor?: number | null
          name?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          plan_id: string
          starts_at: string
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          plan_id: string
          starts_at?: string
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          plan_id?: string
          starts_at?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_rent_terms: {
        Row: {
          amount_minor: number
          created_at: string
          due_day: number
          effective_from: string
          id: string
          tenant_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          due_day: number
          effective_from: string
          id?: string
          tenant_id: string
          workspace_id: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          due_day?: number
          effective_from?: string
          id?: string
          tenant_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_rent_terms_workspace_id_tenant_id_fkey"
            columns: ["workspace_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      tenants: {
        Row: {
          created_at: string
          full_name: string
          id: string
          lid_jid: string | null
          move_in_date: string
          move_out_date: string | null
          note: string | null
          phone: string
          reminders_paused: boolean
          status: string
          updated_at: string
          whatsapp_jid: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          lid_jid?: string | null
          move_in_date: string
          move_out_date?: string | null
          note?: string | null
          phone: string
          reminders_paused?: boolean
          status?: string
          updated_at?: string
          whatsapp_jid?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          lid_jid?: string | null
          move_in_date?: string
          move_out_date?: string | null
          note?: string | null
          phone?: string
          reminders_paused?: boolean
          status?: string
          updated_at?: string
          whatsapp_jid?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenants_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_errors: {
        Row: {
          created_at: string
          execution_id: string | null
          id: number
          message: string
          node_name: string | null
          workflow_name: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          execution_id?: string | null
          id?: never
          message: string
          node_name?: string | null
          workflow_name: string
          workspace_id?: string | null
        }
        Update: {
          created_at?: string
          execution_id?: string | null
          id?: never
          message?: string
          node_name?: string | null
          workflow_name?: string
          workspace_id?: string | null
        }
        Relationships: []
      }
      workspaces: {
        Row: {
          created_at: string
          grace_days: number
          id: string
          name: string
          owner_phone: string | null
          payment_instructions: string | null
          sender_id: string | null
          display_name: string | null
          signature: string | null
          reminder_offsets: number[]
          send_window_end: string
          send_window_start: string
          slug: string
          status: string
          timezone: string
          unclear_retry_limit: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grace_days?: number
          id?: string
          name: string
          owner_phone?: string | null
          payment_instructions?: string | null
          sender_id?: string | null
          display_name?: string | null
          signature?: string | null
          reminder_offsets?: number[]
          send_window_end?: string
          send_window_start?: string
          slug: string
          status?: string
          timezone?: string
          unclear_retry_limit?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          grace_days?: number
          id?: string
          name?: string
          owner_phone?: string | null
          payment_instructions?: string | null
          sender_id?: string | null
          display_name?: string | null
          signature?: string | null
          reminder_offsets?: number[]
          send_window_end?: string
          send_window_start?: string
          slug?: string
          status?: string
          timezone?: string
          unclear_retry_limit?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      tenant_list_v: {
        Row: {
          active: boolean | null
          current_rent_minor: number | null
          display_label: string | null
          due_date: string | null
          due_day: number | null
          full_name: string | null
          move_in_date: string | null
          move_out_date: string | null
          overdue_days: number | null
          period_end: string | null
          period_start: string | null
          phone: string | null
          rent_due_amount_minor: number | null
          rent_due_id: string | null
          rent_due_status: string | null
          reminders_paused: boolean | null
          sort_rank: number | null
          tenant_id: string | null
          workspace_id: string | null
        }
        Relationships: []
      }
      rent_dues_v: {
        Row: {
          amount_minor: number | null
          display_label: string | null
          due_date: string | null
          id: string | null
          overdue_days: number | null
          status: string | null
          tenant_id: string | null
          workspace_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      create_tenant: {
        Args: {
          target_workspace_id: string
          tenant_full_name: string
          tenant_phone: string
          tenant_monthly_rent_minor: number
          tenant_move_in_date: string
          tenant_note?: string | null
        }
        Returns: string
      }
      update_tenant: {
        Args: { target_tenant_id: string; tenant_full_name: string; tenant_phone: string; tenant_note?: string | null }
        Returns: undefined
      }
      change_rent: {
        Args: { target_tenant_id: string; new_amount_minor: number; new_effective_from: string }
        Returns: string
      }
      mark_rent_due_paid: {
        Args: { target_rent_due_id: string }
        Returns: {
          result_status: string
          result_already_paid: boolean
          result_confirmed_at: string
          result_confirmed_by: string
        }[]
      }
      set_reminders_paused: {
        Args: { target_tenant_id: string; paused: boolean }
        Returns: undefined
      }
      deactivate_tenant: {
        Args: { target_tenant_id: string; tenant_move_out_date: string }
        Returns: undefined
      }
      tenant_counts: {
        Args: { target_workspace_id: string }
        Returns: {
          all_active: number
          overdue: number
          due: number
          upcoming: number
          not_verified: number
          paid: number
          paused: number
          inactive: number
          active_tenant_limit: number | null
        }[]
      }
      rent_history: {
        Args: {
          target_workspace_id: string
          month_start: string
          status_filter?: string
          tenant_filter?: string | null
          search_text?: string | null
          page_limit?: number
          page_offset?: number
        }
        Returns: {
          rent_due_id: string
          tenant_id: string
          tenant_name: string
          due_date: string
          period_start: string
          period_end: string
          amount_minor: number
          display_label: string
          overdue_days: number | null
          paid_on: string | null
          source: string | null
          reason: string | null
        }[]
      }
      rent_history_totals: {
        Args: { target_workspace_id: string; month_start: string; tenant_filter?: string | null; search_text?: string | null }
        Returns: {
          collected_minor: number
          expected_minor: number
          all_count: number
          paid_count: number
          not_verified_count: number
          due_count: number
          overdue_count: number
          upcoming_count: number
          not_verified_minor: number
          open_minor: number
          overdue_minor: number
          pending_count: number
          pending_minor: number
        }[]
      }
      rent_history_trend: {
        Args: { target_workspace_id: string; end_month: string; month_count?: number }
        Returns: {
          month_start: string
          collected_minor: number
          expected_minor: number
          all_count: number
          paid_count: number
          not_verified_count: number
          due_count: number
          overdue_count: number
          upcoming_count: number
          not_verified_minor: number
          open_minor: number
          overdue_minor: number
          pending_count: number
          pending_minor: number
        }[]
      }
      mark_notifications_read: {
        Args: { notification_ids: string[] }
        Returns: number
      }
      mark_all_notifications_read: {
        Args: Record<string, never>
        Returns: number
      }
      update_reminder_settings: {
        Args: { new_offsets: number[]; new_window_start: string; new_window_end: string; new_grace_days: number }
        Returns: { reminder_offsets: number[]; send_window_start: string; send_window_end: string; grace_days: number }[]
      }
      settings_overview: {
        Args: Record<string, never>
        Returns: {
          workspace_id: string
          workspace_name: string
          owner_email: string
          sender_status: string
          sender_phone: string | null
          last_health_check_at: string | null
          reminder_offsets: number[]
          send_window_start: string
          send_window_end: string
          grace_days: number
          plan_name: string | null
          active_tenant_limit: number | null
          active_tenant_count: number
        }[]
      }
      message_previews: {
        Args: Record<string, never>
        Returns: { label: string; preview: string }[]
      }
      messaging_is_down: {
        Args: Record<string, never>
        Returns: boolean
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

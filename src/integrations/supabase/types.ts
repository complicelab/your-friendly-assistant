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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      crm_activities: {
        Row: {
          activity_type: string
          actor_type: string
          body: string | null
          channel: string | null
          contact_id: string
          created_at: string
          direction: string | null
          external_id: string | null
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          actor_type?: string
          body?: string | null
          channel?: string | null
          contact_id: string
          created_at?: string
          direction?: string | null
          external_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          activity_type?: string
          actor_type?: string
          body?: string | null
          channel?: string | null
          contact_id?: string
          created_at?: string
          direction?: string | null
          external_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "crm_activities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_agent_jobs: {
        Row: {
          attempts: number
          available_at: string
          contact_id: string | null
          created_at: string
          event_type: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          contact_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          available_at?: string
          contact_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_agent_jobs_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_availability_exceptions: {
        Row: {
          created_at: string
          date: string
          end_time: string | null
          id: string
          is_available: boolean
          reason: string | null
          start_time: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          end_time?: string | null
          id?: string
          is_available?: boolean
          reason?: string | null
          start_time?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          end_time?: string | null
          id?: string
          is_available?: boolean
          reason?: string | null
          start_time?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      crm_availability_rules: {
        Row: {
          active: boolean
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          start_time: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      crm_booking_settings: {
        Row: {
          active: boolean
          admin_email: string
          admin_whatsapp: string | null
          booking_title: string
          buffer_minutes: number
          created_at: string
          id: string
          meeting_duration_minutes: number
          slot_minutes: number
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          admin_email?: string
          admin_whatsapp?: string | null
          booking_title?: string
          buffer_minutes?: number
          created_at?: string
          id?: string
          meeting_duration_minutes?: number
          slot_minutes?: number
          timezone?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          admin_email?: string
          admin_whatsapp?: string | null
          booking_title?: string
          buffer_minutes?: number
          created_at?: string
          id?: string
          meeting_duration_minutes?: number
          slot_minutes?: number
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      crm_calendar_connections: {
        Row: {
          booking_duration_checked_at: string | null
          booking_duration_minutes: number | null
          booking_duration_observations: number
          booking_duration_status: string
          calendar_id: string
          connected_at: string
          google_email: string
          id: number
          last_cron_at: string | null
          last_error: string | null
          last_synced_at: string | null
          refresh_token_encrypted: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_duration_checked_at?: string | null
          booking_duration_minutes?: number | null
          booking_duration_observations?: number
          booking_duration_status?: string
          calendar_id: string
          connected_at?: string
          google_email: string
          id?: number
          last_cron_at?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          refresh_token_encrypted: string
          updated_at?: string
        }
        Update: {
          booking_duration_checked_at?: string | null
          booking_duration_minutes?: number | null
          booking_duration_observations?: number
          booking_duration_status?: string
          calendar_id?: string
          connected_at?: string
          google_email?: string
          id?: number
          last_cron_at?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          refresh_token_encrypted?: string
          updated_at?: string
        }
        Relationships: []
      }
      crm_calendar_event_reviews: {
        Row: {
          action: string
          calendar_id: string
          event_id: string
          reviewed_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          calendar_id: string
          event_id: string
          reviewed_at?: string
        }
        Update: {
          action?: string
          calendar_id?: string
          event_id?: string
          reviewed_at?: string
        }
        Relationships: []
      }
      crm_calendar_oauth_states: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          nonce: string
          requested_by: string
          verifier_encrypted: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          nonce: string
          requested_by: string
          verifier_encrypted: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          nonce?: string
          requested_by?: string
          verifier_encrypted?: string
        }
        Relationships: []
      }
      crm_contacts: {
        Row: {
          agent_enabled: boolean
          agent_status: string
          brand_name: string | null
          business_type: string | null
          consent_at: string | null
          consent_marketing: boolean
          consent_service: boolean
          consent_text: string | null
          country: string | null
          country_code: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          last_contact_at: string | null
          meta_lead_id: string | null
          metadata: NonNullable<Json>
          need: string | null
          next_follow_up_at: string | null
          notes: string | null
          owner_email: string
          profession: string | null
          solution_interest: string | null
          source: string
          source_detail: string | null
          status: string
          updated_at: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          whatsapp: string | null
          whatsapp_thread_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_enabled?: boolean
          agent_status?: string
          brand_name?: string | null
          business_type?: string | null
          consent_at?: string | null
          consent_marketing?: boolean
          consent_service?: boolean
          consent_text?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          last_contact_at?: string | null
          meta_lead_id?: string | null
          metadata?: NonNullable<Json>
          need?: string | null
          next_follow_up_at?: string | null
          notes?: string | null
          owner_email?: string
          profession?: string | null
          solution_interest?: string | null
          source?: string
          source_detail?: string | null
          status?: string
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          whatsapp?: string | null
          whatsapp_thread_id?: string | null
        }
        Update: {
          agent_enabled?: boolean
          agent_status?: string
          brand_name?: string | null
          business_type?: string | null
          consent_at?: string | null
          consent_marketing?: boolean
          consent_service?: boolean
          consent_text?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          last_contact_at?: string | null
          meta_lead_id?: string | null
          metadata?: NonNullable<Json>
          need?: string | null
          next_follow_up_at?: string | null
          notes?: string | null
          owner_email?: string
          profession?: string | null
          solution_interest?: string | null
          source?: string
          source_detail?: string | null
          status?: string
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          whatsapp?: string | null
          whatsapp_thread_id?: string | null
        }
        Relationships: []
      }
      crm_meetings: {
        Row: {
          admin_email: string
          admin_whatsapp: string | null
          attendance_reminder_at: string | null
          attendance_responded_at: string | null
          attendance_response_source: string | null
          attendance_response_text: string | null
          attendance_status: string
          attendee_email: string | null
          attendee_whatsapp: string | null
          calendar_cancel_pending: boolean
          calendar_cancel_synced_at: string | null
          contact_id: string
          created_at: string
          email_notification_status: string
          ends_at: string
          external_calendar_id: string | null
          id: string
          meeting_type: string
          meeting_url: string | null
          notes: string | null
          service_interest: string | null
          source: string
          starts_at: string
          status: string
          timezone: string
          title: string
          updated_at: string
          whatsapp_notification_status: string
        }
        ComputedFields: never
        Insert: {
          admin_email?: string
          admin_whatsapp?: string | null
          attendance_reminder_at?: string | null
          attendance_responded_at?: string | null
          attendance_response_source?: string | null
          attendance_response_text?: string | null
          attendance_status?: string
          attendee_email?: string | null
          attendee_whatsapp?: string | null
          calendar_cancel_pending?: boolean
          calendar_cancel_synced_at?: string | null
          contact_id: string
          created_at?: string
          email_notification_status?: string
          ends_at: string
          external_calendar_id?: string | null
          id?: string
          meeting_type?: string
          meeting_url?: string | null
          notes?: string | null
          service_interest?: string | null
          source?: string
          starts_at: string
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
          whatsapp_notification_status?: string
        }
        Update: {
          admin_email?: string
          admin_whatsapp?: string | null
          attendance_reminder_at?: string | null
          attendance_responded_at?: string | null
          attendance_response_source?: string | null
          attendance_response_text?: string | null
          attendance_status?: string
          attendee_email?: string | null
          attendee_whatsapp?: string | null
          calendar_cancel_pending?: boolean
          calendar_cancel_synced_at?: string | null
          contact_id?: string
          created_at?: string
          email_notification_status?: string
          ends_at?: string
          external_calendar_id?: string | null
          id?: string
          meeting_type?: string
          meeting_url?: string | null
          notes?: string | null
          service_interest?: string | null
          source?: string
          starts_at?: string
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
          whatsapp_notification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_meetings_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_notifications: {
        Row: {
          attempts: number
          channel: string
          contact_id: string | null
          created_at: string
          id: string
          last_error: string | null
          meeting_id: string | null
          payload: NonNullable<Json>
          recipient: string
          recipient_type: string
          sent_at: string | null
          status: string
          template_key: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: string
          contact_id?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          meeting_id?: string | null
          payload?: NonNullable<Json>
          recipient: string
          recipient_type: string
          sent_at?: string | null
          status?: string
          template_key: string
        }
        Update: {
          attempts?: number
          channel?: string
          contact_id?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          meeting_id?: string | null
          payload?: NonNullable<Json>
          recipient?: string
          recipient_type?: string
          sent_at?: string | null
          status?: string
          template_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_notifications_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_notifications_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "crm_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_tasks: {
        Row: {
          assigned_to: string
          completed_at: string | null
          contact_id: string
          created_at: string
          due_at: string | null
          id: string
          metadata: NonNullable<Json>
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string
          completed_at?: string | null
          contact_id: string
          created_at?: string
          due_at?: string | null
          id?: string
          metadata?: NonNullable<Json>
          status?: string
          title: string
        }
        Update: {
          assigned_to?: string
          completed_at?: string | null
          contact_id?: string
          created_at?: string
          due_at?: string | null
          id?: string
          metadata?: NonNullable<Json>
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_tasks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      crm_apply_attendance_agent_event: {
        Args: {
          p_event_type: string
          p_payload: Json
          p_timestamp: string
          p_wa_id: string
        }
        Returns: string
      }
      crm_attach_google_calendar_event: {
        Args: {
          p_contact_id: string
          p_end: string
          p_event_id: string
          p_meeting_url?: string
          p_start: string
          p_title: string
        }
        Returns: string
      }
      crm_classify_attendance_reply: {
        Args: { p_text: string }
        Returns: string
      }
      crm_public_available_slots: {
        Args: { p_days?: number; p_start_date: string }
        Returns: {
          slot_end: string
          slot_start: string
        }[]
      }
      crm_public_book_meeting: {
        Args: {
          p_brand_name: string
          p_consent_text?: string
          p_country: string
          p_country_code: string
          p_email: string
          p_full_name: string
          p_solution_interest: string
          p_starts_at: string
          p_whatsapp: string
        }
        Returns: string
      }
      crm_receive_whatsapp_event: {
        Args: {
          p_event_type: string
          p_payload: Json
          p_timestamp: string
          p_wa_id: string
        }
        Returns: string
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

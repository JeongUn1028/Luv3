
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "comments": {
                  Row: {
                    "author_id": string,"content": string,"created_at": string,"date_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"content": string,"created_at"?: string,"date_id": string,"id"?: string
                  }
                  Update: {
                    "author_id"?: string,"content"?: string,"created_at"?: string,"date_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_date_id_fkey"
      columns: ["date_id"]
isOneToOne: false
      referencedRelation: "dates"
      referencedColumns: ["id"]
    }
                  ]
                },"couple_photo": {
                  Row: {
                    "id": boolean,"path": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"path"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"path"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"dates": {
                  Row: {
                    "author_id": string,"cover_photo_id": string | null,"created_at": string,"date": string,"end_date": string | null,"event_date": string | null,"event_id": string | null,"id": string,"memo": string | null,"revision": string,"tags": (string)[],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"cover_photo_id"?: string | null,"created_at"?: string,"date": string,"end_date"?: string | null,"event_date"?: string | null,"event_id"?: string | null,"id"?: string,"memo"?: string | null,"revision"?: string,"tags"?: (string)[],"title": string
                  }
                  Update: {
                    "author_id"?: string,"cover_photo_id"?: string | null,"created_at"?: string,"date"?: string,"end_date"?: string | null,"event_date"?: string | null,"event_id"?: string | null,"id"?: string,"memo"?: string | null,"revision"?: string,"tags"?: (string)[],"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dates_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dates_cover_photo_id_fkey"
      columns: ["cover_photo_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dates_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_exceptions": {
                  Row: {
                    "date": string,"event_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"event_id": string
                  }
                  Update: {
                    "date"?: string,"event_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_exceptions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "author_id": string,"created_at": string,"date": string,"end_date": string | null,"id": string,"is_split_from_repeat": boolean,"is_together": boolean,"memo": string | null,"place": string | null,"repeat_parent_id": string | null,"repeat_rule": string | null,"repeat_until": string | null,"revision": string,"start_time": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"created_at"?: string,"date": string,"end_date"?: string | null,"id"?: string,"is_split_from_repeat"?: boolean,"is_together"?: boolean,"memo"?: string | null,"place"?: string | null,"repeat_parent_id"?: string | null,"repeat_rule"?: string | null,"repeat_until"?: string | null,"revision"?: string,"start_time"?: string | null,"title": string
                  }
                  Update: {
                    "author_id"?: string,"created_at"?: string,"date"?: string,"end_date"?: string | null,"id"?: string,"is_split_from_repeat"?: boolean,"is_together"?: boolean,"memo"?: string | null,"place"?: string | null,"repeat_parent_id"?: string | null,"repeat_rule"?: string | null,"repeat_until"?: string | null,"revision"?: string,"start_time"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_repeat_parent_id_fkey"
      columns: ["repeat_parent_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "activity_seen_at": string,"created_at": string,"email": string,"id": string,"nickname": string,"seen_release_version": string | null,"todo_list_view": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_seen_at"?: string,"created_at"?: string,"email": string,"id": string,"nickname": string,"seen_release_version"?: string | null,"todo_list_view"?: string
                  }
                  Update: {
                    "activity_seen_at"?: string,"created_at"?: string,"email"?: string,"id"?: string,"nickname"?: string,"seen_release_version"?: string | null,"todo_list_view"?: string
                  }
                  Relationships: [
                    
                  ]
                },"photo_groups": {
                  Row: {
                    "caption": string | null,"created_at": string,"date_id": string,"id": string,"place": string,"place_lat": number,"place_lng": number,"place_name": string | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"created_at"?: string,"date_id": string,"id": string,"place": string,"place_lat": number,"place_lng": number,"place_name"?: string | null,"sort_order": number
                  }
                  Update: {
                    "caption"?: string | null,"created_at"?: string,"date_id"?: string,"id"?: string,"place"?: string,"place_lat"?: number,"place_lng"?: number,"place_name"?: string | null,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "photo_groups_date_id_fkey"
      columns: ["date_id"]
isOneToOne: false
      referencedRelation: "dates"
      referencedColumns: ["id"]
    }
                  ]
                },"photo_trash": {
                  Row: {
                    "date_id": string,"deleted_at": string,"deleted_by": string | null,"deleted_with_record": boolean,"id": string,"path": string,"photo_id": string,"record_date": string | null,"record_title": string | null,"taken_at": string | null,"thumb_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date_id": string,"deleted_at"?: string,"deleted_by"?: string | null,"deleted_with_record": boolean,"id"?: string,"path": string,"photo_id": string,"record_date"?: string | null,"record_title"?: string | null,"taken_at"?: string | null,"thumb_path": string
                  }
                  Update: {
                    "date_id"?: string,"deleted_at"?: string,"deleted_by"?: string | null,"deleted_with_record"?: boolean,"id"?: string,"path"?: string,"photo_id"?: string,"record_date"?: string | null,"record_title"?: string | null,"taken_at"?: string | null,"thumb_path"?: string
                  }
                  Relationships: [
                    
                  ]
                },"photos": {
                  Row: {
                    "created_at": string,"date_id": string,"group_id": string,"id": string,"path": string,"sort_order": number,"taken_at": string | null,"thumb_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date_id": string,"group_id": string,"id"?: string,"path": string,"sort_order"?: number,"taken_at"?: string | null,"thumb_path": string
                  }
                  Update: {
                    "created_at"?: string,"date_id"?: string,"group_id"?: string,"id"?: string,"path"?: string,"sort_order"?: number,"taken_at"?: string | null,"thumb_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "photos_date_id_fkey"
      columns: ["date_id"]
isOneToOne: false
      referencedRelation: "dates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photos_group_id_fkey"
      columns: ["group_id","date_id"]
isOneToOne: false
      referencedRelation: "photo_groups"
      referencedColumns: ["id","date_id"]
    }
                  ]
                },"push_sent": {
                  Row: {
                    "kind": string,"recipient_ids": (string)[],"release_token": string,"sent_at": string,"target_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"recipient_ids"?: (string)[],"release_token"?: string,"sent_at"?: string,"target_id": string
                  }
                  Update: {
                    "kind"?: string,"recipient_ids"?: (string)[],"release_token"?: string,"sent_at"?: string,"target_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_settings": {
                  Row: {
                    "badge_count": number,"member_id": string,"notify_comment": boolean,"notify_event": boolean,"notify_record": boolean,"notify_todo": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_count"?: number,"member_id": string,"notify_comment"?: boolean,"notify_event"?: boolean,"notify_record"?: boolean,"notify_todo"?: boolean
                  }
                  Update: {
                    "badge_count"?: number,"member_id"?: string,"notify_comment"?: boolean,"notify_event"?: boolean,"notify_record"?: boolean,"notify_todo"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_settings_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"member_id": string,"p256dh": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"member_id"?: string,"p256dh": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"member_id"?: string,"p256dh"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"todos": {
                  Row: {
                    "author_id": string,"completed_at": string | null,"content": string,"created_at": string,"event_id": string | null,"event_not_yet_date": string | null,"id": string,"revision": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"completed_at"?: string | null,"content": string,"created_at"?: string,"event_id"?: string | null,"event_not_yet_date"?: string | null,"id"?: string,"revision"?: string,"sort_order"?: number
                  }
                  Update: {
                    "author_id"?: string,"completed_at"?: string | null,"content"?: string,"created_at"?: string,"event_id"?: string | null,"event_not_yet_date"?: string | null,"id"?: string,"revision"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "todos_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "todos_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "album_first_page":
{ Args: { "p_limit": number }; Returns: {
              "created_at": string,"date": string,"end_date": string,"id": string,"records_version": string,"tags": (string)[],"thumb_path": string,"title": string,"total_count": number
            }[]
                           },
"are_valid_date_tags":
{ Args: { "p_tags": (string)[] }; Returns: boolean
                           },
"assert_date_record_fields":
{ Args: { "p_date": string,"p_end_date": string,"p_title": string }; Returns: undefined
                           },
"assert_photo_groups":
{ Args: { "p_cover_photo_id": string,"p_groups": Json }; Returns: undefined
                           },
"claim_partner_push":
{ Args: { "p_kind": string,"p_member_id": string,"p_target_id": string }; Returns: Json
                           },
"clear_couple_photo":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"clear_push_badge":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"count_date_tags":
{ Args: Record<PropertyKey, never>; Returns: {
              "count": number,"tag": string
            }[]
                           },
"create_date_record":
{ Args: { "p_cover_photo_id": string,"p_date": string,"p_end_date"?: string,"p_event_date"?: string,"p_event_id"?: string,"p_groups": Json,"p_id": string,"p_memo": string,"p_tags"?: (string)[],"p_title": string }; Returns: string
                           },
"date_records_version":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"delete_push_subscriptions":
{ Args: { "p_endpoints": (string)[] }; Returns: undefined
                           },
"detach_event_occurrence":
{ Args: { "p_date": string,"p_event_id": string,"p_expected_revisions"?: (string)[],"p_memo"?: string,"p_new_event_id"?: string,"p_occurrence_date": string,"p_place"?: string,"p_start_time"?: string,"p_title": string }; Returns: string
                           },
"flatten_photo_groups":
{ Args: { "p_groups": Json }; Returns: {
              "group_id": string,"photo": Json,"sort_order": number
            }[]
                           },
"has_unseen_partner_activity":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_kept_album_file":
{ Args: { "p_name": string }; Returns: boolean
                           },
"is_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"keepalive":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"link_date_record":
{ Args: { "p_date_id": string,"p_event_date": string,"p_event_id": string }; Returns: undefined
                           },
"list_partner_activity":
{ Args: Record<PropertyKey, never>; Returns: {
              "author_nickname": string,"content": string,"created_at": string,"is_new": boolean,"kind": string,"on_date": string,"record_id": string,"record_title": string,"target_id": string
            }[]
                           },
"mark_partner_activity_seen":
{ Args: { "p_seen_at": string }; Returns: undefined
                           },
"move_todo":
{ Args: { "p_id": string,"p_offset": number }; Returns: undefined
                           },
"release_partner_push":
{ Args: { "p_kind": string,"p_release_token": string,"p_target_id": string }; Returns: undefined
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"schedule_todo":
{ Args: { "p_date": string,"p_end_date"?: string,"p_event_id": string,"p_expected_revisions"?: (string)[],"p_is_together": boolean,"p_memo"?: string,"p_place"?: string,"p_revision": string,"p_start_time"?: string,"p_title": string,"p_todo_id": string }; Returns: undefined
                           },
"schedule_todos":
{ Args: { "p_date": string,"p_end_date"?: string,"p_event_id": string,"p_expected_revisions"?: (string)[],"p_is_together": boolean,"p_memo"?: string,"p_place"?: string,"p_revision": string,"p_start_time"?: string,"p_title": string,"p_todo_ids": (string)[] }; Returns: undefined
                           },
"search_date_records":
{ Args: { "p_before_created_at"?: string,"p_before_date"?: string,"p_before_id"?: string,"p_limit"?: number,"p_tag"?: string,"p_words"?: (string)[] }; Returns: {
              "created_at": string,"date": string,"end_date": string,"id": string,"tags": (string)[],"thumb_path": string,"title": string,"total_count": number
            }[]
                           },
"set_couple_photo":
{ Args: { "p_path": string }; Returns: string
                           },
"set_event_todo":
{ Args: { "p_event_id": string,"p_expected_todo_id"?: string,"p_todo_id"?: string }; Returns: undefined
                           },
"set_event_todos":
{ Args: { "p_event_id": string,"p_expected_todo_ids": (string)[],"p_todo_ids": (string)[] }; Returns: undefined
                           },
"set_push_notify":
{ Args: { "p_enabled": boolean,"p_kind": string }; Returns: undefined
                           },
"set_seen_release_version":
{ Args: { "p_version": string }; Returns: undefined
                           },
"set_todo_list_view":
{ Args: { "p_view": string }; Returns: undefined
                           },
"swap_couple_photo_path":
{ Args: { "p_path": string }; Returns: string
                           },
"to_short_region_name":
{ Args: { "p_place": string }; Returns: string
                           },
"unlink_date_record":
{ Args: { "p_date_id": string,"p_event_id": string }; Returns: undefined
                           },
"update_date_record":
{ Args: { "p_cover_photo_id": string,"p_date": string,"p_end_date"?: string,"p_expected_revisions"?: (string)[],"p_groups": Json,"p_id": string,"p_memo": string,"p_new_revision"?: string,"p_tags"?: (string)[],"p_title": string }; Returns: (string)[]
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const


export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_usage": {
                  Row: {
                    "count": number,"day": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"day"?: string,"user_id": string
                  }
                  Update: {
                    "count"?: number,"day"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"blocks": {
                  Row: {
                    "blocked_id": string,"blocker_id": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_id": string,"blocker_id"?: string,"created_at"?: string
                  }
                  Update: {
                    "blocked_id"?: string,"blocker_id"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_id_fkey"
      columns: ["blocked_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_id_fkey"
      columns: ["blocker_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bookmarks": {
                  Row: {
                    "created_at": string,"step_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"step_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"step_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookmarks_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookmarks_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookmarks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bucket_list_items": {
                  Row: {
                    "country_code": string | null,"created_at": string,"done_at": string | null,"done_trip_id": string | null,"id": string,"location": unknown,"note": string | null,"owner_id": string,"place_name": string | null,"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "country_code"?: string | null,"created_at"?: string,"done_at"?: string | null,"done_trip_id"?: string | null,"id"?: string,"location"?: unknown,"note"?: string | null,"owner_id"?: string,"place_name"?: string | null,"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "country_code"?: string | null,"created_at"?: string,"done_at"?: string | null,"done_trip_id"?: string | null,"id"?: string,"location"?: unknown,"note"?: string | null,"owner_id"?: string,"place_name"?: string | null,"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "bucket_list_items_done_trip_id_fkey"
      columns: ["done_trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bucket_list_items_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"edited_at": string | null,"id": string,"parent_id": string | null,"step_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"parent_id"?: string | null,"step_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"parent_id"?: string | null,"step_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["id"]
    }
                  ]
                },"diary_entries": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"shared": boolean,"trip_day_id": string,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"shared"?: boolean,"trip_day_id": string,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"shared"?: boolean,"trip_day_id"?: string,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "diary_entries_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diary_entries_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diary_entries_trip_id_trip_day_id_fkey"
      columns: ["trip_id","trip_day_id"]
isOneToOne: false
      referencedRelation: "trip_days"
      referencedColumns: ["trip_id","id"]
    }
                  ]
                },"entitlements": {
                  Row: {
                    "billing_issue": boolean,"expires_at": string | null,"period_type": string,"product_id": string,"store": string,"synced_at": string,"user_id": string,"will_renew": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_issue"?: boolean,"expires_at"?: string | null,"period_type": string,"product_id": string,"store": string,"synced_at"?: string,"user_id": string,"will_renew"?: boolean
                  }
                  Update: {
                    "billing_issue"?: boolean,"expires_at"?: string | null,"period_type"?: string,"product_id"?: string,"store"?: string,"synced_at"?: string,"user_id"?: string,"will_renew"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "entitlements_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_attendees": {
                  Row: {
                    "approved": boolean,"created_at": string,"event_id": string,"removed_at": string | null,"status": Database["public"]['Enums']["event_attendee_status"],"updated_at": string,"user_id": string,"waitlisted_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved"?: boolean,"created_at"?: string,"event_id": string,"removed_at"?: string | null,"status": Database["public"]['Enums']["event_attendee_status"],"updated_at"?: string,"user_id": string,"waitlisted_at"?: string | null
                  }
                  Update: {
                    "approved"?: boolean,"created_at"?: string,"event_id"?: string,"removed_at"?: string | null,"status"?: Database["public"]['Enums']["event_attendee_status"],"updated_at"?: string,"user_id"?: string,"waitlisted_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_attendees_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_attendees_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "shared_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_attendees_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_reports": {
                  Row: {
                    "created_at": string,"details": string | null,"event_id": string | null,"id": string,"message_id": string | null,"reason": Database["public"]['Enums']["report_reason"],"reported_user_id": string | null,"reporter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: string | null,"event_id"?: string | null,"id"?: string,"message_id"?: string | null,"reason": Database["public"]['Enums']["report_reason"],"reported_user_id"?: string | null,"reporter_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"details"?: string | null,"event_id"?: string | null,"id"?: string,"message_id"?: string | null,"reason"?: Database["public"]['Enums']["report_reason"],"reported_user_id"?: string | null,"reporter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_reports_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_reports_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "shared_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_reports_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_reports_reported_user_id_fkey"
      columns: ["reported_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "area_location": unknown,"cancelled_at": string | null,"capacity": number | null,"city": string | null,"country_code": string | null,"created_at": string,"description": string | null,"ends_at": string | null,"hide_exact_location": boolean,"host_id": string,"id": string,"kind": Database["public"]['Enums']["event_kind"],"location": unknown,"map_location": unknown,"meeting_note": string | null,"place_name": string | null,"requires_approval": boolean,"starts_at": string,"title": string,"trip_id": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "area_location": unknown,"cancelled_at"?: string | null,"capacity"?: number | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string | null,"hide_exact_location"?: boolean,"host_id"?: string,"id"?: string,"kind": Database["public"]['Enums']["event_kind"],"location": unknown,"map_location": unknown,"meeting_note"?: string | null,"place_name"?: string | null,"requires_approval"?: boolean,"starts_at": string,"title": string,"trip_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "area_location"?: unknown,"cancelled_at"?: string | null,"capacity"?: number | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string | null,"hide_exact_location"?: boolean,"host_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["event_kind"],"location"?: unknown,"map_location"?: unknown,"meeting_note"?: string | null,"place_name"?: string | null,"requires_approval"?: boolean,"starts_at"?: string,"title"?: string,"trip_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_splits": {
                  Row: {
                    "created_at": string,"expense_id": string,"settled": boolean,"settled_at": string | null,"share": number,"trip_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expense_id": string,"settled"?: boolean,"settled_at"?: string | null,"share": number,"trip_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expense_id"?: string,"settled"?: boolean,"settled_at"?: string | null,"share"?: number,"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_splits_trip_id_expense_id_fkey"
      columns: ["trip_id","expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "expense_splits_trip_id_expense_id_fkey"
      columns: ["trip_id","expense_id"]
isOneToOne: false
      referencedRelation: "shared_expenses"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "expense_splits_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"amount_home": number | null,"category": Database["public"]['Enums']["expense_category"],"created_at": string,"currency": string,"fx_rate": number | null,"home_currency": string,"id": string,"note": string | null,"payer_id": string,"spent_at": string,"split_method": Database["public"]['Enums']["split_method"] | null,"step_id": string | null,"trip_day_id": string | null,"trip_id": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"amount_home"?: number | null,"category"?: Database["public"]['Enums']["expense_category"],"created_at"?: string,"currency": string,"fx_rate"?: number | null,"home_currency": string,"id"?: string,"note"?: string | null,"payer_id"?: string,"spent_at"?: string,"split_method"?: Database["public"]['Enums']["split_method"] | null,"step_id"?: string | null,"trip_day_id"?: string | null,"trip_id": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "amount"?: number,"amount_home"?: number | null,"category"?: Database["public"]['Enums']["expense_category"],"created_at"?: string,"currency"?: string,"fx_rate"?: number | null,"home_currency"?: string,"id"?: string,"note"?: string | null,"payer_id"?: string,"spent_at"?: string,"split_method"?: Database["public"]['Enums']["split_method"] | null,"step_id"?: string | null,"trip_day_id"?: string | null,"trip_id"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_payer_id_fkey"
      columns: ["payer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_trip_id_step_id_fkey"
      columns: ["trip_id","step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "expenses_trip_id_step_id_fkey"
      columns: ["trip_id","step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "expenses_trip_id_trip_day_id_fkey"
      columns: ["trip_id","trip_day_id"]
isOneToOne: false
      referencedRelation: "trip_days"
      referencedColumns: ["trip_id","id"]
    }
                  ]
                },"follows_trips": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"status": Database["public"]['Enums']["follow_status"],"trip_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"status"?: Database["public"]['Enums']["follow_status"],"trip_id": string,"user_id"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"status"?: Database["public"]['Enums']["follow_status"],"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "follows_trips_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "follows_trips_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"follows_users": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"followee_id": string,"follower_id": string,"status": Database["public"]['Enums']["follow_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"followee_id": string,"follower_id"?: string,"status"?: Database["public"]['Enums']["follow_status"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"followee_id"?: string,"follower_id"?: string,"status"?: Database["public"]['Enums']["follow_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "follows_users_followee_id_fkey"
      columns: ["followee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "follows_users_follower_id_fkey"
      columns: ["follower_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hidden_zones": {
                  Row: {
                    "center": unknown,"created_at": string,"id": string,"name": string,"owner_id": string,"radius_m": number
                  }
                  ComputedFields: never
                  Insert: {
                    "center": unknown,"created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"radius_m": number
                  }
                  Update: {
                    "center"?: unknown,"created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"radius_m"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "hidden_zones_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"likes": {
                  Row: {
                    "created_at": string,"step_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"step_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"step_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "likes_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "likes_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "likes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"live_locations": {
                  Row: {
                    "accuracy_m": number | null,"expires_at": string,"location": unknown,"recorded_at": string | null,"started_at": string,"trip_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"expires_at": string,"location"?: unknown,"recorded_at"?: string | null,"started_at"?: string,"trip_id": string,"user_id": string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"expires_at"?: string,"location"?: unknown,"recorded_at"?: string | null,"started_at"?: string,"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_locations_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_locations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"media": {
                  Row: {
                    "bucket": Database["public"]['Enums']["media_bucket"],"caption": string | null,"created_at": string,"duration_s": number | null,"external_url": string | null,"height": number | null,"id": string,"kind": Database["public"]['Enums']["media_kind"],"mime_type": string | null,"object_key": string | null,"owner_id": string,"step_id": string | null,"taken_at": string | null,"trip_day_id": string | null,"trip_id": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"] | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket"?: Database["public"]['Enums']["media_bucket"],"caption"?: string | null,"created_at"?: string,"duration_s"?: number | null,"external_url"?: string | null,"height"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["media_kind"],"mime_type"?: string | null,"object_key"?: string | null,"owner_id"?: string,"step_id"?: string | null,"taken_at"?: string | null,"trip_day_id"?: string | null,"trip_id": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"] | null,"width"?: number | null
                  }
                  Update: {
                    "bucket"?: Database["public"]['Enums']["media_bucket"],"caption"?: string | null,"created_at"?: string,"duration_s"?: number | null,"external_url"?: string | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["media_kind"],"mime_type"?: string | null,"object_key"?: string | null,"owner_id"?: string,"step_id"?: string | null,"taken_at"?: string | null,"trip_day_id"?: string | null,"trip_id"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"] | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_trip_day_fkey"
      columns: ["trip_id","trip_day_id"]
isOneToOne: false
      referencedRelation: "trip_days"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "media_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_trip_id_step_id_fkey"
      columns: ["trip_id","step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "media_trip_id_step_id_fkey"
      columns: ["trip_id","step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["trip_id","id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string | null,"created_at": string,"edited_at": string | null,"event_id": string | null,"id": string,"media_id": string | null,"sender_id": string,"trip_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"edited_at"?: string | null,"event_id"?: string | null,"id"?: string,"media_id"?: string | null,"sender_id"?: string,"trip_id"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"edited_at"?: string | null,"event_id"?: string | null,"id"?: string,"media_id"?: string | null,"sender_id"?: string,"trip_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "shared_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_media_id_fkey"
      columns: ["media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_media_id_fkey"
      columns: ["media_id"]
isOneToOne: false
      referencedRelation: "shared_media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"packing_items": {
                  Row: {
                    "assigned_to": string | null,"checked_at": string | null,"checked_by": string | null,"created_at": string,"created_by": string,"id": string,"is_checked": boolean,"label": string,"quantity": number,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"is_checked"?: boolean,"label": string,"quantity"?: number,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"is_checked"?: boolean,"label"?: string,"quantity"?: number,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "packing_items_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packing_items_checked_by_fkey"
      columns: ["checked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packing_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packing_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"planned_stops": {
                  Row: {
                    "country_code": string | null,"created_at": string,"created_by": string,"estimated_cost": number | null,"estimated_currency": string | null,"id": string,"location": unknown,"nights": number | null,"note": string | null,"place_name": string | null,"planned_date": string | null,"position": number,"step_id": string | null,"title": string | null,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country_code"?: string | null,"created_at"?: string,"created_by"?: string,"estimated_cost"?: number | null,"estimated_currency"?: string | null,"id"?: string,"location"?: unknown,"nights"?: number | null,"note"?: string | null,"place_name"?: string | null,"planned_date"?: string | null,"position"?: number,"step_id"?: string | null,"title"?: string | null,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "country_code"?: string | null,"created_at"?: string,"created_by"?: string,"estimated_cost"?: number | null,"estimated_currency"?: string | null,"id"?: string,"location"?: unknown,"nights"?: number | null,"note"?: string | null,"place_name"?: string | null,"planned_date"?: string | null,"position"?: number,"step_id"?: string | null,"title"?: string | null,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "planned_stops_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planned_stops_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planned_stops_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planned_stops_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"poll_options": {
                  Row: {
                    "id": string,"label": string,"poll_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"label": string,"poll_id": string,"position": number
                  }
                  Update: {
                    "id"?: string,"label"?: string,"poll_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "poll_options_poll_id_fkey"
      columns: ["poll_id"]
isOneToOne: false
      referencedRelation: "polls"
      referencedColumns: ["id"]
    }
                  ]
                },"poll_votes": {
                  Row: {
                    "created_at": string,"option_id": string,"poll_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"option_id": string,"poll_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"option_id"?: string,"poll_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "poll_votes_poll_id_option_id_fkey"
      columns: ["poll_id","option_id"]
isOneToOne: false
      referencedRelation: "poll_options"
      referencedColumns: ["poll_id","id"]
    },{
      foreignKeyName: "poll_votes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"polls": {
                  Row: {
                    "allows_multiple": boolean,"closes_at": string | null,"created_at": string,"created_by": string,"id": string,"question": string,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allows_multiple"?: boolean,"closes_at"?: string | null,"created_at"?: string,"created_by": string,"id"?: string,"question": string,"trip_id": string
                  }
                  Update: {
                    "allows_multiple"?: boolean,"closes_at"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"question"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "polls_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "polls_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"privacy_settings": {
                  Row: {
                    "default_location_precision": Database["public"]['Enums']["location_precision"],"share_delay_hours": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "default_location_precision"?: Database["public"]['Enums']["location_precision"],"share_delay_hours"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "default_location_precision"?: Database["public"]['Enums']["location_precision"],"share_delay_hours"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "privacy_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"bio": string | null,"created_at": string,"display_name": string | null,"home_currency": string,"id": string,"is_private": boolean,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"home_currency"?: string,"id": string,"is_private"?: boolean,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"home_currency"?: string,"id"?: string,"is_private"?: boolean,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"reports": {
                  Row: {
                    "comment_id": string | null,"created_at": string,"details": string | null,"id": string,"reason": Database["public"]['Enums']["report_reason"],"reported_user_id": string | null,"reporter_id": string,"step_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "comment_id"?: string | null,"created_at"?: string,"details"?: string | null,"id"?: string,"reason": Database["public"]['Enums']["report_reason"],"reported_user_id"?: string | null,"reporter_id"?: string,"step_id"?: string | null
                  }
                  Update: {
                    "comment_id"?: string | null,"created_at"?: string,"details"?: string | null,"id"?: string,"reason"?: Database["public"]['Enums']["report_reason"],"reported_user_id"?: string | null,"reporter_id"?: string,"step_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_comment_id_fkey"
      columns: ["comment_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reported_user_id_fkey"
      columns: ["reported_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["id"]
    }
                  ]
                },"route_points": {
                  Row: {
                    "accuracy_m": number | null,"altitude_m": number | null,"id": number,"location": unknown,"recorded_at": string,"trip_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"altitude_m"?: number | null,"id"?: never,"location": unknown,"recorded_at": string,"trip_id": string,"user_id"?: string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"altitude_m"?: number | null,"id"?: never,"location"?: unknown,"recorded_at"?: string,"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "route_points_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "route_points_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"share_links": {
                  Row: {
                    "created_at": string,"created_by": string,"id": string,"revoked_at": string | null,"show_expenses": boolean,"token": string,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"id"?: string,"revoked_at"?: string | null,"show_expenses"?: boolean,"token"?: string,"trip_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"id"?: string,"revoked_at"?: string | null,"show_expenses"?: boolean,"token"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "share_links_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "share_links_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"steps": {
                  Row: {
                    "arrived_at": string,"author_id": string,"country_code": string | null,"created_at": string,"departed_at": string | null,"id": string,"location": unknown,"location_precision": Database["public"]['Enums']["location_precision"],"place_name": string | null,"publish_after": string | null,"story": string | null,"title": string | null,"trip_day_id": string | null,"trip_id": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arrived_at": string,"author_id"?: string,"country_code"?: string | null,"created_at"?: string,"departed_at"?: string | null,"id"?: string,"location": unknown,"location_precision"?: Database["public"]['Enums']["location_precision"],"place_name"?: string | null,"publish_after"?: string | null,"story"?: string | null,"title"?: string | null,"trip_day_id"?: string | null,"trip_id": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"] | null
                  }
                  Update: {
                    "arrived_at"?: string,"author_id"?: string,"country_code"?: string | null,"created_at"?: string,"departed_at"?: string | null,"id"?: string,"location"?: unknown,"location_precision"?: Database["public"]['Enums']["location_precision"],"place_name"?: string | null,"publish_after"?: string | null,"story"?: string | null,"title"?: string | null,"trip_day_id"?: string | null,"trip_id"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "steps_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "steps_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "steps_trip_id_trip_day_id_fkey"
      columns: ["trip_id","trip_day_id"]
isOneToOne: false
      referencedRelation: "trip_days"
      referencedColumns: ["trip_id","id"]
    }
                  ]
                },"trip_budgets": {
                  Row: {
                    "amount": number,"currency": string,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"currency": string,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"currency"?: string,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_budgets_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: true
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_days": {
                  Row: {
                    "created_at": string,"date": string,"day_number": number,"id": string,"title": string | null,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"day_number": number,"id"?: string,"title"?: string | null,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"day_number"?: number,"id"?: string,"title"?: string | null,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_days_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_invites": {
                  Row: {
                    "created_at": string,"created_by": string,"expires_at": string,"id": string,"max_uses": number | null,"revoked_at": string | null,"role": Database["public"]['Enums']["trip_role"],"token": string,"trip_id": string,"use_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"expires_at"?: string,"id"?: string,"max_uses"?: number | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["trip_role"],"token"?: string,"trip_id": string,"use_count"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"expires_at"?: string,"id"?: string,"max_uses"?: number | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["trip_role"],"token"?: string,"trip_id"?: string,"use_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_invites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_invites_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_members": {
                  Row: {
                    "color": number,"created_at": string,"invited_by": string | null,"joined_at": string | null,"role": Database["public"]['Enums']["trip_role"],"status": Database["public"]['Enums']["member_status"],"trip_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: number,"created_at"?: string,"invited_by"?: string | null,"joined_at"?: string | null,"role"?: Database["public"]['Enums']["trip_role"],"status": Database["public"]['Enums']["member_status"],"trip_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "color"?: number,"created_at"?: string,"invited_by"?: string | null,"joined_at"?: string | null,"role"?: Database["public"]['Enums']["trip_role"],"status"?: Database["public"]['Enums']["member_status"],"trip_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_members_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_viewers": {
                  Row: {
                    "created_at": string,"trip_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"trip_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_viewers_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_viewers_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"trips": {
                  Row: {
                    "allow_join_requests": boolean,"created_at": string,"description": string | null,"end_date": string | null,"id": string,"owner_id": string,"start_date": string,"template_of": string | null,"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_join_requests"?: boolean,"created_at"?: string,"description"?: string | null,"end_date"?: string | null,"id"?: string,"owner_id"?: string,"start_date": string,"template_of"?: string | null,"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "allow_join_requests"?: boolean,"created_at"?: string,"description"?: string | null,"end_date"?: string | null,"id"?: string,"owner_id"?: string,"start_date"?: string,"template_of"?: string | null,"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "trips_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trips_template_of_fkey"
      columns: ["template_of"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "shared_events": {
                  Row: {
                    "cancelled_at": string | null,"capacity": number | null,"city": string | null,"country_code": string | null,"created_at": string | null,"description": string | null,"ends_at": string | null,"exact_location": boolean | null,"going_count": number | null,"hide_exact_location": boolean | null,"host_avatar_url": string | null,"host_id": string | null,"host_name": string | null,"host_username": string | null,"id": string | null,"kind": Database["public"]['Enums']["event_kind"] | null,"location": unknown,"map_location": unknown,"maybe_count": number | null,"meeting_note": string | null,"my_status": Database["public"]['Enums']["event_attendee_status"] | null,"place_name": string | null,"removed": boolean | null,"requested_count": number | null,"requires_approval": boolean | null,"starts_at": string | null,"title": string | null,"trip_id": string | null,"visibility": Database["public"]['Enums']["visibility"] | null,"waitlist_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "events_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shared_expenses": {
                  Row: {
                    "amount": number | null,"amount_home": number | null,"category": Database["public"]['Enums']["expense_category"] | null,"created_at": string | null,"currency": string | null,"home_currency": string | null,"id": string | null,"note": string | null,"payer_id": string | null,"spent_at": string | null,"split_method": Database["public"]['Enums']["split_method"] | null,"step_id": string | null,"trip_day_id": string | null,"trip_id": string | null,"visibility": Database["public"]['Enums']["visibility"] | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "expenses_payer_id_fkey"
      columns: ["payer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_trip_id_trip_day_id_fkey"
      columns: ["trip_id","trip_day_id"]
isOneToOne: false
      referencedRelation: "trip_days"
      referencedColumns: ["trip_id","id"]
    }
                  ]
                },"shared_media": {
                  Row: {
                    "bucket": Database["public"]['Enums']["media_bucket"] | null,"caption": string | null,"created_at": string | null,"duration_s": number | null,"external_url": string | null,"height": number | null,"id": string | null,"kind": Database["public"]['Enums']["media_kind"] | null,"mime_type": string | null,"object_key": string | null,"owner_id": string | null,"step_id": string | null,"taken_at": string | null,"trip_day_id": string | null,"trip_id": string | null,"visibility": Database["public"]['Enums']["visibility"] | null,"width": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "media_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_trip_day_fkey"
      columns: ["trip_id","trip_day_id"]
isOneToOne: false
      referencedRelation: "trip_days"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "media_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_trip_id_step_id_fkey"
      columns: ["trip_id","step_id"]
isOneToOne: false
      referencedRelation: "shared_steps"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "media_trip_id_step_id_fkey"
      columns: ["trip_id","step_id"]
isOneToOne: false
      referencedRelation: "steps"
      referencedColumns: ["trip_id","id"]
    }
                  ]
                },"shared_steps": {
                  Row: {
                    "arrived_at": string | null,"author_id": string | null,"country_code": string | null,"created_at": string | null,"departed_at": string | null,"id": string | null,"location": unknown,"location_precision": Database["public"]['Enums']["location_precision"] | null,"place_name": string | null,"publish_after": string | null,"story": string | null,"title": string | null,"trip_day_id": string | null,"trip_id": string | null,"visibility": Database["public"]['Enums']["visibility"] | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "steps_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "steps_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "steps_trip_id_trip_day_id_fkey"
      columns: ["trip_id","trip_day_id"]
isOneToOne: false
      referencedRelation: "trip_days"
      referencedColumns: ["trip_id","id"]
    }
                  ]
                }
          }
          Functions: {
            "claim_ai_credit":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"copy_trip_as_template":
{ Args: { "p_start_date": string,"p_title"?: string,"p_trip_id": string }; Returns: string
                           },
"create_poll":
{ Args: { "p_allows_multiple"?: boolean,"p_closes_at"?: string,"p_options": (string)[],"p_question": string,"p_trip_id": string }; Returns: string
                           },
"discover_events":
{ Args: { "p_after_id"?: string,"p_after_starts_at"?: string,"p_city"?: string,"p_east"?: number,"p_from"?: string,"p_kinds"?: (Database["public"]['Enums']["event_kind"])[],"p_limit"?: number,"p_north"?: number,"p_south"?: number,"p_to"?: string,"p_west"?: number }; Returns: {
              "cancelled_at": string | null,
"capacity": number | null,
"city": string | null,
"country_code": string | null,
"created_at": string | null,
"description": string | null,
"ends_at": string | null,
"exact_location": boolean | null,
"going_count": number | null,
"hide_exact_location": boolean | null,
"host_avatar_url": string | null,
"host_id": string | null,
"host_name": string | null,
"host_username": string | null,
"id": string | null,
"kind": Database["public"]['Enums']["event_kind"] | null,
"location": unknown,
"map_location": unknown,
"maybe_count": number | null,
"meeting_note": string | null,
"my_status": Database["public"]['Enums']["event_attendee_status"] | null,
"place_name": string | null,
"removed": boolean | null,
"requested_count": number | null,
"requires_approval": boolean | null,
"starts_at": string | null,
"title": string | null,
"trip_id": string | null,
"visibility": Database["public"]['Enums']["visibility"] | null,
"waitlist_count": number | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "shared_events"
        isOneToOne: false
        isSetofReturn: true
      } },
"ensure_trip_day":
{ Args: { "p_date": string,"p_trip_id": string }; Returns: string
                           },
"explore_trips":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_sort"?: string }; Returns: {
              "countries": (string)[],"cover_height": number,"cover_id": string,"cover_object_key": string,"cover_width": number,"description": string,"end_date": string,"id": string,"like_count": number,"owner_avatar_url": string,"owner_display_name": string,"owner_id": string,"owner_username": string,"rank": number,"recent_like_count": number,"start_date": string,"step_count": number,"title": string
            }[]
                           },
"feed_page":
{ Args: { "p_before"?: string,"p_before_id"?: string,"p_limit"?: number,"p_saved"?: boolean }; Returns: {
              "arrived_at": string,"author_avatar_url": string,"author_display_name": string,"author_id": string,"author_is_private": boolean,"author_username": string,"bookmarked": boolean,"comment_count": number,"country_code": string,"created_at": string,"id": string,"like_count": number,"liked": boolean,"photos": Json,"place_name": string,"story": string,"title": string,"trip_id": string,"trip_title": string
            }[]
                           },
"follow_counts":
{ Args: { "p_user_id": string }; Returns: {
              "followers": number,"following": number,"requests": number
            }[]
                           },
"invite_preview":
{ Args: { "p_token": string }; Returns: {
              "end_date": string,"member_count": number,"owner_avatar_url": string,"owner_name": string,"owner_username": string,"role": Database["public"]['Enums']["trip_role"],"start_date": string,"state": string,"title": string,"trip_id": string
            }[]
                           },
"invite_to_trip":
{ Args: { "p_role"?: Database["public"]['Enums']["trip_role"],"p_trip_id": string,"p_user_id": string }; Returns: Database["public"]['Enums']["member_status"]
                           },
"join_trip_with_invite":
{ Args: { "p_token": string }; Returns: string
                           },
"leave_trip":
{ Args: { "p_trip_id": string }; Returns: undefined
                           },
"media_bucket_moves":
{ Args: { "p_limit"?: number }; Returns: {
              "from_bucket": Database["public"]['Enums']["media_bucket"],"id": string,"kind": Database["public"]['Enums']["media_kind"],"mime_type": string,"object_key": string,"to_bucket": Database["public"]['Enums']["media_bucket"]
            }[]
                           },
"on_this_day":
{ Args: { "p_date": string,"p_limit"?: number,"p_time_zone"?: string }; Returns: {
              "arrived_at": string,"photo_id": string,"photo_object_key": string,"place_name": string,"step_id": string,"title": string,"trip_id": string,"trip_title": string,"years_ago": number
            }[]
                           },
"photo_upload_bucket":
{ Args: { "p_step_id"?: string,"p_trip_id": string }; Returns: Database["public"]['Enums']["media_bucket"]
                           },
"refund_ai_credit":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"remove_event_attendee":
{ Args: { "p_event_id": string,"p_user_id": string }; Returns: undefined
                           },
"remove_trip_member":
{ Args: { "p_trip_id": string,"p_user_id": string }; Returns: undefined
                           },
"request_to_join_trip":
{ Args: { "p_trip_id": string }; Returns: Database["public"]['Enums']["member_status"]
                           },
"respond_to_event_request":
{ Args: { "p_approve": boolean,"p_event_id": string,"p_user_id": string }; Returns: Database["public"]['Enums']["event_attendee_status"]
                           },
"respond_to_join_request":
{ Args: { "p_approve": boolean,"p_trip_id": string,"p_user_id": string }; Returns: undefined
                           },
"respond_to_trip_invitation":
{ Args: { "p_accept": boolean,"p_trip_id": string }; Returns: undefined
                           },
"rsvp_event":
{ Args: { "p_event_id": string,"p_status": Database["public"]['Enums']["event_attendee_status"] }; Returns: Database["public"]['Enums']["event_attendee_status"]
                           },
"set_expense_splits":
{ Args: { "p_expense_id": string,"p_method": Database["public"]['Enums']["split_method"],"p_splits": Json }; Returns: undefined
                           },
"set_trip_member_role":
{ Args: { "p_role": Database["public"]['Enums']["trip_role"],"p_trip_id": string,"p_user_id": string }; Returns: undefined
                           },
"settle_up":
{ Args: { "p_trip_id": string,"p_user_id": string }; Returns: number
                           },
"share_trip":
{ Args: { "p_token": string }; Returns: Json
                           },
"start_live_location":
{ Args: { "p_duration": string,"p_trip_id": string }; Returns: string
                           },
"stop_live_location":
{ Args: { "p_trip_id": string }; Returns: undefined
                           },
"trip_balances":
{ Args: { "p_trip_id": string }; Returns: {
              "amount": number,"creditor_id": string,"currency": string,"debtor_id": string
            }[]
                           },
"update_live_location":
{ Args: { "p_accuracy_m"?: number,"p_lat": number,"p_lng": number,"p_recorded_at"?: string,"p_trip_id": string }; Returns: boolean
                           },
"vote_in_poll":
{ Args: { "p_option_ids": (string)[],"p_poll_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "event_attendee_status": "going"|"maybe"|"waitlist"|"declined"|"requested","event_kind": "meetup"|"hike"|"festival"|"tour","expense_category": "food"|"transport"|"accommodation"|"activities"|"shopping"|"visa"|"other","follow_status": "pending"|"accepted","location_precision": "exact"|"city"|"country"|"hidden","media_bucket": "private"|"public","media_kind": "photo"|"video","member_status": "invited"|"requested"|"joined"|"left","report_reason": "spam"|"harassment"|"inappropriate"|"privacy"|"other","split_method": "equal"|"percent"|"custom","trip_role": "owner"|"co_organizer"|"member"|"viewer","visibility": "public"|"followers"|"selected"|"private"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "event_attendee_status": ["going", "maybe", "waitlist", "declined", "requested"],"event_kind": ["meetup", "hike", "festival", "tour"],"expense_category": ["food", "transport", "accommodation", "activities", "shopping", "visa", "other"],"follow_status": ["pending", "accepted"],"location_precision": ["exact", "city", "country", "hidden"],"media_bucket": ["private", "public"],"media_kind": ["photo", "video"],"member_status": ["invited", "requested", "joined", "left"],"report_reason": ["spam", "harassment", "inappropriate", "privacy", "other"],"split_method": ["equal", "percent", "custom"],"trip_role": ["owner", "co_organizer", "member", "viewer"],"visibility": ["public", "followers", "selected", "private"]
          }
        }
} as const

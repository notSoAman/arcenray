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
      content_reports: {
        Row: {
          created_at: string
          film_id: string | null
          id: string
          message_id: string | null
          profile_id: string | null
          reason: string
          reporter_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          film_id?: string | null
          id?: string
          message_id?: string | null
          profile_id?: string | null
          reason: string
          reporter_id: string
          status?: string
        }
        Update: {
          created_at?: string
          film_id?: string | null
          id?: string
          message_id?: string | null
          profile_id?: string | null
          reason?: string
          reporter_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_reports_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          user_high: string
          user_low: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_high: string
          user_low: string
        }
        Update: {
          created_at?: string
          id?: string
          user_high?: string
          user_low?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_user_high_fkey"
            columns: ["user_high"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_low_fkey"
            columns: ["user_low"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      film_bookmarks: {
        Row: {
          created_at: string
          film_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          film_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          film_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "film_bookmarks_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      film_credits: {
        Row: {
          created_at: string
          display_name: string
          film_id: string
          id: string
          profile_id: string | null
          role: string
          verification_state: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          film_id: string
          id?: string
          profile_id?: string | null
          role: string
          verification_state?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          film_id?: string
          id?: string
          profile_id?: string | null
          role?: string
          verification_state?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "film_credits_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_credits_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_credits_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      film_likes: {
        Row: {
          created_at: string
          film_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          film_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          film_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "film_likes_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      films: {
        Row: {
          created_at: string
          duration_seconds: number | null
          film_asset_id: string | null
          film_key: string | null
          genres: string[]
          hook_asset_id: string | null
          hook_key: string | null
          id: string
          language: string | null
          location_city: string | null
          mood_tags: string[]
          owner_id: string
          poster_asset_id: string | null
          poster_key: string | null
          provider_id: string | null
          published_at: string | null
          search_document: unknown
          source: string
          status: string
          synopsis: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          film_asset_id?: string | null
          film_key?: string | null
          genres?: string[]
          hook_asset_id?: string | null
          hook_key?: string | null
          id?: string
          language?: string | null
          location_city?: string | null
          mood_tags?: string[]
          owner_id: string
          poster_asset_id?: string | null
          poster_key?: string | null
          provider_id?: string | null
          published_at?: string | null
          search_document?: never
          source?: string
          status?: string
          synopsis?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          film_asset_id?: string | null
          film_key?: string | null
          genres?: string[]
          hook_asset_id?: string | null
          hook_key?: string | null
          id?: string
          language?: string | null
          location_city?: string | null
          mood_tags?: string[]
          owner_id?: string
          poster_asset_id?: string | null
          poster_key?: string | null
          provider_id?: string | null
          published_at?: string | null
          search_document?: never
          source?: string
          status?: string
          synopsis?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "films_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_id: string | null
          body: string
          client_id: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          film_id: string | null
          id: string
          media_kind: string | null
          media_url: string | null
          reply_to_id: string | null
          sender_id: string
          sticker_id: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_id?: string | null
          body: string
          client_id?: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          film_id?: string | null
          id?: string
          media_kind?: string | null
          media_url?: string | null
          reply_to_id?: string | null
          sender_id: string
          sticker_id?: string | null
        }
        Update: {
          attachment_id?: string | null
          body?: string
          client_id?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          film_id?: string | null
          id?: string
          media_kind?: string | null
          media_url?: string | null
          reply_to_id?: string | null
          sender_id?: string
          sticker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notice_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          notice_id: string
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          notice_id: string
          parent_id?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          notice_id?: string
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notice_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notice_comments_notice_id_fkey"
            columns: ["notice_id"]
            isOneToOne: false
            referencedRelation: "project_notices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notice_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "notice_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      notice_inquiries: {
        Row: {
          applicant_id: string
          attached_film_ids: string[]
          created_at: string
          id: string
          note: string
          notice_id: string
          role: string
          status: string
          updated_at: string
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          attached_film_ids?: string[]
          created_at?: string
          id?: string
          note: string
          notice_id: string
          role: string
          status?: string
          updated_at?: string
          work_mode?: string
        }
        Update: {
          applicant_id?: string
          attached_film_ids?: string[]
          created_at?: string
          id?: string
          note?: string
          notice_id?: string
          role?: string
          status?: string
          updated_at?: string
          work_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "notice_inquiries_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notice_inquiries_notice_id_fkey"
            columns: ["notice_id"]
            isOneToOne: false
            referencedRelation: "project_notices"
            referencedColumns: ["id"]
          },
        ]
      }
      notice_sparks: {
        Row: {
          created_at: string
          notice_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          notice_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          notice_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notice_sparks_notice_id_fkey"
            columns: ["notice_id"]
            isOneToOne: false
            referencedRelation: "project_notices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notice_sparks_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          bio: string
          created_at: string
          full_name: string
          handle: string
          id: string
          is_official: boolean
          location_city: string | null
          onboarding_completed: boolean
          profile_pic_key: string | null
          roles: string[]
          search_document: unknown
          skills_gear: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bio?: string
          created_at?: string
          full_name?: string
          handle: string
          id: string
          is_official?: boolean
          location_city?: string | null
          onboarding_completed?: boolean
          profile_pic_key?: string | null
          roles?: string[]
          search_document?: never
          skills_gear?: string[]
          updated_at?: string
        }
        Update: {
          bio?: string
          created_at?: string
          full_name?: string
          handle?: string
          id?: string
          is_official?: boolean
          location_city?: string | null
          onboarding_completed?: boolean
          profile_pic_key?: string | null
          roles?: string[]
          search_document?: never
          skills_gear?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      project_notices: {
        Row: {
          created_at: string
          id: string
          location_city: string | null
          logline: string
          owner_id: string
          roles_filled: string[]
          roles_needed: string[]
          spark_count: number
          stage: string
          status: string
          synopsis: string
          teaser_script: string
          title: string
          updated_at: string
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_city?: string | null
          logline: string
          owner_id: string
          roles_filled?: string[]
          roles_needed?: string[]
          spark_count?: number
          stage?: string
          status?: string
          synopsis?: string
          teaser_script?: string
          title: string
          updated_at?: string
          work_mode?: string
        }
        Update: {
          created_at?: string
          id?: string
          location_city?: string | null
          logline?: string
          owner_id?: string
          roles_filled?: string[]
          roles_needed?: string[]
          spark_count?: number
          stage?: string
          status?: string
          synopsis?: string
          teaser_script?: string
          title?: string
          updated_at?: string
          work_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_notices_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_rooms: {
        Row: {
          created_at: string
          huddle_url: string | null
          id: string
          notice_id: string | null
          owner_id: string
          phase: string
          script_text: string
          script_version: string
          synopsis: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          huddle_url?: string | null
          id?: string
          notice_id?: string | null
          owner_id: string
          phase?: string
          script_text?: string
          script_version?: string
          synopsis?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          huddle_url?: string | null
          id?: string
          notice_id?: string | null
          owner_id?: string
          phase?: string
          script_text?: string
          script_version?: string
          synopsis?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_rooms_notice_id_fkey"
            columns: ["notice_id"]
            isOneToOne: true
            referencedRelation: "project_notices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_rooms_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      room_assets: {
        Row: {
          asset_url: string
          category: string
          created_at: string
          id: string
          name: string
          notes: string
          room_id: string
          uploaded_by: string
          version_label: string
        }
        ComputedFields: never
        Insert: {
          asset_url: string
          category?: string
          created_at?: string
          id?: string
          name: string
          notes?: string
          room_id: string
          uploaded_by: string
          version_label?: string
        }
        Update: {
          asset_url?: string
          category?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string
          room_id?: string
          uploaded_by?: string
          version_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_assets_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_assets_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      room_members: {
        Row: {
          is_owner: boolean
          joined_at: string
          profile_id: string
          role: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          is_owner?: boolean
          joined_at?: string
          profile_id: string
          role?: string
          room_id: string
        }
        Update: {
          is_owner?: boolean
          joined_at?: string
          profile_id?: string
          role?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "room_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      room_messages: {
        Row: {
          body: string
          channel: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_system: boolean
          media_kind: string | null
          media_url: string | null
          reply_to_id: string | null
          room_id: string
          sender_id: string
          sticker_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          channel?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_system?: boolean
          media_kind?: string | null
          media_url?: string | null
          reply_to_id?: string | null
          room_id: string
          sender_id: string
          sticker_id?: string | null
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_system?: boolean
          media_kind?: string | null
          media_url?: string | null
          reply_to_id?: string | null
          room_id?: string
          sender_id?: string
          sticker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "room_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      room_script_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          room_id: string
          scene_heading: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          room_id: string
          scene_heading: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          room_id?: string
          scene_heading?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_script_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_script_notes_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_storyboard_shots: {
        Row: {
          audio_cue: string
          created_at: string
          id: string
          lens: string
          movement: string
          room_id: string
          shot_code: string
          sort_order: number
          status: string
        }
        ComputedFields: never
        Insert: {
          audio_cue?: string
          created_at?: string
          id?: string
          lens?: string
          movement?: string
          room_id: string
          shot_code: string
          sort_order?: number
          status?: string
        }
        Update: {
          audio_cue?: string
          created_at?: string
          id?: string
          lens?: string
          movement?: string
          room_id?: string
          shot_code?: string
          sort_order?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_storyboard_shots_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_tasks: {
        Row: {
          assignee_id: string | null
          created_at: string
          created_by: string
          department: string
          id: string
          room_id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          created_at?: string
          created_by: string
          department?: string
          id?: string
          room_id: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string
          department?: string
          id?: string
          room_id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_tasks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_timecode_notes: {
        Row: {
          asset_id: string | null
          author_id: string
          body: string
          created_at: string
          id: string
          room_id: string
          timecode_seconds: number
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          author_id: string
          body: string
          created_at?: string
          id?: string
          room_id: string
          timecode_seconds: number
        }
        Update: {
          asset_id?: string | null
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          room_id?: string
          timecode_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "room_timecode_notes_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "room_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_timecode_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_timecode_notes_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "project_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      backend_abort_multipart: {
        Args: { p_asset: string; p_owner: string }
        Returns: Json
      }
      backend_asset: { Args: { p_id: string; p_owner: string }; Returns: Json }
      backend_begin_account_deletion: {
        Args: {
          p_clerk_deleted?: boolean
          p_issuer: string
          p_profile?: string
          p_subject: string
        }
        Returns: string
      }
      backend_begin_promotion: {
        Args: { p_id: string; p_owner: string }
        Returns: string
      }
      backend_chat_attachment: {
        Args: { p_action: string; p_actor: string; p_data: Json }
        Returns: Json
      }
      backend_claim_chat_push_jobs: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          id: string
          lease: string
          message_id: string
          preview: string
          recipient_id: string
          send_before: string
          sender_name: string
          ticket: string
          token: string
        }[]
      }
      backend_claim_expired_assets: {
        Args: Record<PropertyKey, never>
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "media_assets"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      backend_claim_film_publication: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      backend_claim_index_jobs: {
        Args: { p_limit?: number }
        Returns: {
          content: string
          entity_id: string
          kind: string
          owner_id: string
          source_updated_at: string
          version: number
        }[]
      }
      backend_claim_media_jobs: {
        Args: { p_limit?: number }
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "media_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      backend_claim_media_processing_job: {
        Args: { p_lease_seconds?: number }
        Returns: Json
      }
      backend_claim_multipart_operation: {
        Args: { p_asset: string; p_operation: string; p_owner: string }
        Returns: Json
      }
      backend_complete_multipart: {
        Args: { p_asset: string; p_owner: string; p_token: string }
        Returns: Json
      }
      backend_create_multipart: {
        Args: {
          p_bytes: number
          p_draft: string
          p_fingerprint: string
          p_owner: string
          p_request: string
        }
        Returns: Json
      }
      backend_defer_account_deletion: {
        Args: { p_job: string }
        Returns: undefined
      }
      backend_defer_media_job: {
        Args: { p_asset: string; p_available_at: string; p_version: number }
        Returns: undefined
      }
      backend_duplicate_sources: {
        Args: Record<PropertyKey, never>
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "media_assets"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      backend_enqueue_expired_media: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      backend_expired_assets: {
        Args: Record<PropertyKey, never>
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "media_assets"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      backend_fail_media_job: {
        Args: { p_asset: string; p_error: string; p_version: number }
        Returns: undefined
      }
      backend_fail_media_processing_job: {
        Args: { p_error: string; p_job: string; p_token: string }
        Returns: boolean
      }
      backend_finish_account_deletion: {
        Args: { p_job: string }
        Returns: boolean
      }
      backend_finish_chat_push_job: {
        Args: {
          p_id: string
          p_lease: string
          p_result: string
          p_ticket?: string
        }
        Returns: boolean
      }
      backend_finish_film_publication: {
        Args: { p_film: string; p_token: string }
        Returns: boolean
      }
      backend_finish_index_job: {
        Args: {
          p_id: string
          p_kind: string
          p_success: boolean
          p_version: number
        }
        Returns: boolean
      }
      backend_finish_media_job: {
        Args: { p_asset: string; p_version: number }
        Returns: boolean
      }
      backend_finish_media_processing_job: {
        Args: {
          p_duration: number
          p_height: number
          p_job: string
          p_output_bytes: number
          p_output_etag: string
          p_sha256: string
          p_token: string
          p_width: number
        }
        Returns: boolean
      }
      backend_finish_promotion:
        | {
            Args: { p_id: string; p_owner: string; p_token: string }
            Returns: Json
          }
        | {
            Args: {
              p_bytes: number
              p_content_type: string
              p_id: string
              p_owner: string
              p_public_etag: string
              p_token: string
            }
            Returns: Json
          }
      backend_heartbeat_media_processing_job: {
        Args: { p_job: string; p_lease_seconds?: number; p_token: string }
        Returns: boolean
      }
      backend_heartbeat_media_processing_progress: {
        Args: { p_job: string; p_stage: string; p_token: string }
        Returns: boolean
      }
      backend_initialize_multipart: {
        Args: {
          p_asset: string
          p_owner: string
          p_token: string
          p_upload_id: string
        }
        Returns: Json
      }
      backend_link_identity: {
        Args: { p_issuer: string; p_profile: string; p_subject: string }
        Returns: undefined
      }
      backend_list_multipart: {
        Args: { p_draft: string; p_owner: string }
        Returns: Json
      }
      backend_manage_chat_push_device: {
        Args: { p_actor: string; p_installation: string; p_token?: string }
        Returns: boolean
      }
      backend_mark_clerk_deleted: {
        Args: { p_job: string }
        Returns: undefined
      }
      backend_mark_processing_object_deleted: {
        Args: { p_cleanup: string }
        Returns: undefined
      }
      backend_multipart: {
        Args: { p_asset: string; p_owner: string }
        Returns: Json
      }
      backend_pending_account_deletions: {
        Args: Record<PropertyKey, never>
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "account_deletion_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      backend_processing_cleanup_batch: {
        Args: { p_limit?: number }
        Returns: {
          cleanup_id: string
          job_id: string
          object_key: string
          purpose: string
        }[]
      }
      backend_processing_output: {
        Args: { p_job: string; p_token: string }
        Returns: Json
      }
      backend_promote_asset: {
        Args: { p_id: string; p_owner: string }
        Returns: Json
      }
      backend_rate_limit: {
        Args: { p_limit: number; p_operation: string; p_user: string }
        Returns: boolean
      }
      backend_record_media_copy: {
        Args: {
          p_area: string
          p_asset: string
          p_bytes: number
          p_content_type: string
          p_etag: string
          p_version: number
        }
        Returns: boolean
      }
      backend_release_asset: { Args: { p_id: string }; Returns: undefined }
      backend_release_multipart_operation: {
        Args: { p_asset: string; p_owner: string; p_token: string }
        Returns: undefined
      }
      backend_retry_film_publication: {
        Args: { p_film: string; p_token: string }
        Returns: undefined
      }
      backend_set_embedding: {
        Args: {
          p_embedding: string
          p_hash: string
          p_id: string
          p_kind: string
          p_owner: string
          p_updated_at: string
        }
        Returns: boolean
      }
      backend_sign_multipart: {
        Args: { p_asset: string; p_owner: string }
        Returns: Json
      }
      backend_source_deleted: { Args: { p_id: string }; Returns: undefined }
      backend_verify_asset: {
        Args: {
          p_bytes: number
          p_duration?: number
          p_etag: string
          p_height: number
          p_id: string
          p_owner: string
          p_width: number
        }
        Returns: Json
      }
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      delete_my_film: {
        Args: { p_confirmation: string; p_film: string }
        Returns: undefined
      }
      ensure_current_profile: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ensure_notice_room: { Args: { p_notice_id: string }; Returns: string }
      get_account_status: { Args: Record<PropertyKey, never>; Returns: Json }
      get_chat_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          last_message_attachment_id: string
          last_message_body: string
          last_message_client_id: string
          last_message_created_at: string
          last_message_id: string
          last_message_sender_id: string
          last_read_at: string
          peer_last_read_at: string
        }[]
      }
      delete_chat_message: {
        Args: { p_message_id: string }
        Returns: Database["public"]["Tables"]["messages"]["Row"]
      }
      delete_room_message: {
        Args: { p_message_id: string }
        Returns: Database["public"]["Tables"]["room_messages"]["Row"]
      }
      edit_chat_message: {
        Args: { p_body: string; p_message_id: string }
        Returns: Database["public"]["Tables"]["messages"]["Row"]
      }
      edit_room_message: {
        Args: { p_body: string; p_message_id: string }
        Returns: Database["public"]["Tables"]["room_messages"]["Row"]
      }
      get_chat_summaries: {
        Args: Record<PropertyKey, never>
        Returns: {
          attachment_id: string | null
          body: string
          client_id: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          film_id: string | null
          id: string
          reply_to_id: string | null
          sender_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_chat_unread_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          unread_count: number
        }[]
      }
      get_film_publication: { Args: { p_film: string }; Returns: Json }
      get_loop_feed: {
        Args: { p_exclude_ids?: string[]; p_limit?: number }
        Returns: {
          created_at: string
          duration_seconds: number | null
          film_asset_id: string | null
          film_key: string | null
          genres: string[]
          hook_asset_id: string | null
          hook_key: string | null
          id: string
          language: string | null
          location_city: string | null
          mood_tags: string[]
          owner_id: string
          poster_asset_id: string | null
          poster_key: string | null
          provider_id: string | null
          published_at: string | null
          search_document: unknown
          source: string
          status: string
          synopsis: string
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "films"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_media_processing_state: { Args: { p_asset: string }; Returns: Json }
      get_moderation_reports: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          film_id: string | null
          id: string
          message_id: string | null
          profile_id: string | null
          reason: string
          reporter_id: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "content_reports"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_asset: { Args: { p_asset_id: string }; Returns: Json }
      get_my_film_feedback: {
        Args: Record<PropertyKey, never>
        Returns: {
          film_id: string
          preference: string
        }[]
      }
      get_my_storage: { Args: Record<PropertyKey, never>; Returns: Json }
      get_personalized_feed: {
        Args: { p_genre?: string; p_limit?: number; p_offset?: number }
        Returns: {
          created_at: string
          duration_seconds: number | null
          film_asset_id: string | null
          film_key: string | null
          genres: string[]
          hook_asset_id: string | null
          hook_key: string | null
          id: string
          language: string | null
          location_city: string | null
          mood_tags: string[]
          owner_id: string
          poster_asset_id: string | null
          poster_key: string | null
          provider_id: string | null
          published_at: string | null
          search_document: unknown
          source: string
          status: string
          synopsis: string
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "films"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      hybrid_search: {
        Args: {
          p_city?: string
          p_embedding?: string
          p_genre?: string
          p_kind?: string
          p_limit?: number
          p_query: string
          p_role?: string
        }
        Returns: {
          id: string
          kind: string
          score: number
          summary: string
          title: string
        }[]
      }
      is_moderator: { Args: Record<PropertyKey, never>; Returns: boolean }
      moderate_film: {
        Args: { p_film: string; p_hidden: boolean; p_reason: string }
        Returns: undefined
      }
      moderate_profile: {
        Args: { p_profile: string; p_reason: string; p_suspended: boolean }
        Returns: undefined
      }
      moderate_report: {
        Args: { p_reason: string; p_report: string; p_status: string }
        Returns: undefined
      }
      open_conversation: { Args: { p_other_user: string }; Returns: string }
      publish_film: {
        Args: { p_film_id: string }
        Returns: {
          created_at: string
          duration_seconds: number | null
          film_asset_id: string | null
          film_key: string | null
          genres: string[]
          hook_asset_id: string | null
          hook_key: string | null
          id: string
          language: string | null
          location_city: string | null
          mood_tags: string[]
          owner_id: string
          poster_asset_id: string | null
          poster_key: string | null
          provider_id: string | null
          published_at: string | null
          search_document: unknown
          source: string
          status: string
          synopsis: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "films"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_event: {
        Args: {
          p_film_id: string
          p_idempotency_key: string
          p_kind: string
          p_watch_seconds?: number
        }
        Returns: undefined
      }
      reserve_upload: {
        Args: { p_bytes: number; p_content_type: string; p_kind: string }
        Returns: Json
      }
      retry_media_processing: { Args: { p_asset: string }; Returns: boolean }
      review_notice_inquiry: {
        Args: { p_decision: string; p_inquiry_id: string }
        Returns: Json
      }
      search_credit_collaborators: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          full_name: string
          handle: string
          profile_id: string
          profile_pic_key: string
        }[]
      }
      set_film_feedback: {
        Args: { p_film_id: string; p_preference: string }
        Returns: undefined
      }
      set_film_publication: {
        Args: { p_enabled: boolean; p_film: string }
        Returns: string
      }
      set_media_processor_capacity: {
        Args: { p_available: number }
        Returns: number
      }
      set_onboarding_preferences: {
        Args: { p_choices: string[] }
        Returns: undefined
      }
      submit_notice_inquiry: {
        Args: {
          p_attached_film_ids: string[]
          p_note: string
          p_notice_id: string
          p_role: string
          p_work_mode: string
        }
        Returns: string
      }
      toggle_notice_spark: { Args: { p_notice_id: string }; Returns: Json }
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

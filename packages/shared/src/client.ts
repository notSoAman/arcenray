import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";
import type { GifSearchResponse } from "./chat.ts";
import {
  gifSearchSchema,
  multipartCreateSchema,
  multipartSignSchema,
  noticeCommentSchema,
  noticeInquirySchema,
  eventSchema,
  filmDraftSchema,
  messageEditSchema,
  messageReactionSchema,
  messageSchema,
  profileInputSchema,
  projectNoticeSchema,
  roomAssetSchema,
  roomMessageEditSchema,
  roomMessageSchema,
  roomPhaseSchema,
  roomScriptNoteSchema,
  roomStoryboardShotSchema,
  roomTaskSchema,
  roomTimecodeNoteSchema,
  searchSchema,
  uploadSchema,
  uuidSchema,
} from "./contracts.ts";
import type {
  MultipartCreateInput,
  MultipartSignInput,
  NoticeCommentInput,
  NoticeInquiryInput,
  FilmDraft,
  ProfileInput,
  ProjectNoticeInput,
  RoomAssetInput,
  RoomMessageInput,
  RoomScriptNoteInput,
  RoomStoryboardShotInput,
  RoomTaskInput,
  RoomTimecodeNoteInput,
  SearchInput,
  UploadInput,
} from "./contracts.ts";

/** Inject the platform's authenticated client; RLS remains the authority. */
export function createArcenrayClient(supabase: SupabaseClient<Database>) {
  async function viewerId(): Promise<string | null> {
    const { data, error } = await supabase.rpc("current_profile_id");
    if (error) throw error;
    return data;
  }
  async function userId() {
    const id = await viewerId();
    if (!id) throw new Error("Sign in to continue");
    return id;
  }
  return {
    supabase,
    viewer: { id: viewerId },
    profiles: {
      get: (id: string) =>
        supabase
          .from("profiles")
          .select("*")
          .eq("id", uuidSchema.parse(id))
          .single(),
      async update(input: ProfileInput) {
        return supabase
          .from("profiles")
          .update(profileInputSchema.parse(input))
          .eq("id", await userId())
          .select()
          .single();
      },
    },
    films: {
      get: (id: string) =>
        supabase
          .from("films")
          .select("*")
          .eq("id", uuidSchema.parse(id))
          .single(),
      async createDraft(input: FilmDraft) {
        return supabase
          .from("films")
          .insert({ ...filmDraftSchema.parse(input), owner_id: await userId() })
          .select()
          .single();
      },
      updateDraft: (id: string, input: FilmDraft) =>
        supabase
          .from("films")
          .update(filmDraftSchema.parse(input))
          .eq("id", uuidSchema.parse(id))
          .in("status", ["draft", "published"])
          .select()
          .single(),
      publish: (id: string) =>
        supabase.functions.invoke("media-upload", {
          body: { action: "publish", film_id: uuidSchema.parse(id) },
        }),
      publishWhenReady: (id: string, enabled: boolean) =>
        supabase.rpc("set_film_publication", {
          p_film: uuidSchema.parse(id),
          p_enabled: enabled,
        }),
      publication: (id: string) =>
        supabase.rpc("get_film_publication", { p_film: uuidSchema.parse(id) }),
      feed: (limit = 20, offset = 0, genre?: string) =>
        supabase.rpc("get_personalized_feed", {
          p_limit: Math.min(50, Math.max(1, limit)),
          p_offset: Math.max(0, offset),
          p_genre: genre,
        }),
    },
    async search(input: SearchInput): Promise<{
      data: {
        results: {
          id: string;
          kind: string;
          title: string;
          summary: string;
          score: number;
        }[];
        mode: "hybrid" | "full_text";
      } | null;
      error: unknown;
    }> {
      const parsed = searchSchema.parse(input);
      if (parsed.query && (await viewerId()))
        return supabase.functions.invoke("search", { body: parsed });
      const { data, error } = await supabase.rpc("hybrid_search", {
        p_query: parsed.query,
        p_kind: parsed.kind,
        p_city: parsed.city,
        p_role: parsed.role,
        p_genre: parsed.genre,
        p_limit: parsed.limit,
      });
      return {
        data: data ? { results: data, mode: "full_text" } : null,
        error,
      };
    },
    loop: {
      page: (excludeIds: string[] = [], limit = 10) => {
        const ids = uuidSchema.array().max(10000).parse(excludeIds);
        return supabase.rpc("get_loop_feed", {
          p_limit: Math.min(50, Math.max(1, limit)),
          p_exclude_ids: ids,
        });
      },
      feedback: (filmId: string, preference: "more" | "less") => {
        if (preference !== "more" && preference !== "less")
          throw new Error("Invalid preference");
        return supabase.rpc("set_film_feedback", {
          p_film_id: uuidSchema.parse(filmId),
          p_preference: preference,
        });
      },
      preferences: () => supabase.rpc("get_my_film_feedback"),
    },
    chat: {
      attachment: {
        create: (input: {
          conversation_id: string;
          name: string;
          content_type: string;
          bytes: number;
        }) =>
          supabase.functions.invoke<{
            asset_id: string;
            upload_url: string;
            headers: Record<string, string>;
          }>("chat-media", { body: { action: "create", ...input } }),
        complete: (assetId: string) =>
          supabase.functions.invoke<{ asset_id: string }>("chat-media", {
            body: { action: "complete", asset_id: uuidSchema.parse(assetId) },
          }),
        download: (assetId: string) =>
          supabase.functions.invoke<{
            url: string;
            name: string;
            content_type: string;
            bytes: number;
          }>("chat-media", {
            body: { action: "download", asset_id: uuidSchema.parse(assetId) },
          }),
      },
      gifs: {
        search: (input: {
          kind?: "gif" | "sticker";
          query?: string;
          page?: number;
          limit?: number;
        }) =>
          supabase.functions.invoke<GifSearchResponse>("chat-gifs", {
            body: gifSearchSchema.parse(input),
          }),
      },
      open: (otherUser: string) =>
        supabase.rpc("open_conversation", {
          p_other_user: uuidSchema.parse(otherUser),
        }),
      messages: (conversation: string) =>
        supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", uuidSchema.parse(conversation))
          .order("created_at", { ascending: false })
          .limit(50),
      async send(input: Parameters<typeof messageSchema.parse>[0]) {
        const parsed = messageSchema.parse(input);
        const sender = await userId();
        const reply = await supabase
          .from("messages")
          .insert({ ...parsed, sender_id: sender })
          .select()
          .single();
        // A lost acknowledgement is safe to retry with the same client ID.
        if (reply.error?.code === "23505" && parsed.client_id) {
          const existing = await supabase
            .from("messages")
            .select("*")
            .eq("sender_id", sender)
            .eq("client_id", parsed.client_id)
            .eq("conversation_id", parsed.conversation_id)
            .single();
          if (existing.data) return existing;
        }
        return reply;
      },
      edit(messageId: string, body: string) {
        const parsed = messageEditSchema.parse({ message_id: messageId, body });
        return supabase.rpc("edit_chat_message", {
          p_message_id: parsed.message_id,
          p_body: parsed.body,
        });
      },
      remove(messageId: string) {
        return supabase.rpc("delete_chat_message", {
          p_message_id: uuidSchema.parse(messageId),
        });
      },
      unreadCounts: () => supabase.rpc("get_chat_unread_counts"),
      reactions: {
        list: (messageIds: string[]) => {
          const ids = uuidSchema.array().max(500).parse(messageIds);
          if (!ids.length) {
            return Promise.resolve({ data: [], error: null });
          }
          return supabase
            .from("message_reactions")
            .select("*")
            .in("message_id", ids);
        },
        async add(messageId: string, emoji: string) {
          const parsed = messageReactionSchema.parse({
            message_id: messageId,
            emoji,
          });
          return supabase
            .from("message_reactions")
            .insert({
              message_id: parsed.message_id,
              user_id: await userId(),
              emoji: parsed.emoji,
            })
            .select()
            .single();
        },
        async remove(messageId: string, emoji: string) {
          const parsed = messageReactionSchema.parse({
            message_id: messageId,
            emoji,
          });
          return supabase
            .from("message_reactions")
            .delete()
            .eq("message_id", parsed.message_id)
            .eq("user_id", await userId())
            .eq("emoji", parsed.emoji);
        },
      },
    },
    credits: {
      search: (query: string) =>
        supabase.rpc("search_credit_collaborators", {
          p_query: query.trim().slice(0, 80),
          p_limit: 8,
        }),
    },
    events: {
      record(input: Parameters<typeof eventSchema.parse>[0]) {
        const event = eventSchema.parse(input);
        return supabase.rpc("record_event", {
          p_film_id: event.film_id,
          p_kind: event.kind,
          p_idempotency_key: event.idempotency_key,
          p_watch_seconds: event.watch_seconds,
        });
      },
    },
    media: {
      multipart: {
        create: (input: MultipartCreateInput) =>
          supabase.functions.invoke<unknown>("media-upload", {
            body: {
              action: "multipart_create",
              ...multipartCreateSchema.parse(input),
            },
          }),
        list: (draftId: string) =>
          supabase.functions.invoke<unknown>("media-upload", {
            body: {
              action: "multipart_list",
              draft_id: uuidSchema.parse(draftId),
            },
          }),
        status: (assetId: string) =>
          supabase.functions.invoke<unknown>("media-upload", {
            body: {
              action: "multipart_status",
              asset_id: uuidSchema.parse(assetId),
            },
          }),
        sign: (input: MultipartSignInput) =>
          supabase.functions.invoke<unknown>("media-upload", {
            body: {
              action: "multipart_sign",
              ...multipartSignSchema.parse(input),
            },
          }),
        finish: (assetId: string) =>
          supabase.functions.invoke<unknown>("media-upload", {
            body: {
              action: "multipart_finish",
              asset_id: uuidSchema.parse(assetId),
            },
          }),
        abort: (assetId: string) =>
          supabase.functions.invoke<unknown>("media-upload", {
            body: {
              action: "multipart_abort",
              asset_id: uuidSchema.parse(assetId),
            },
          }),
      },
      storage: () => supabase.rpc("get_my_storage"),
      processing: {
        status: (assetId: string) =>
          supabase.rpc("get_media_processing_state", {
            p_asset: uuidSchema.parse(assetId),
          }),
        retry: (assetId: string) =>
          supabase.rpc("retry_media_processing", {
            p_asset: uuidSchema.parse(assetId),
          }),
      },
      create: (input: UploadInput) =>
        supabase.functions.invoke("media-upload", {
          body: { action: "create", ...uploadSchema.parse(input) },
        }),
      complete: (assetId: string) =>
        supabase.functions.invoke("media-upload", {
          body: { action: "complete", asset_id: uuidSchema.parse(assetId) },
        }),
    },
    index: (kind: "film" | "profile", id: string) =>
      supabase.functions.invoke("index-entity", {
        body: { kind, id: uuidSchema.parse(id) },
      }),
    board: {
      list: (filter?: { workMode?: "remote" | "hybrid" | "on_set"; limit?: number }) => {
        let q = supabase
          .from("project_notices")
          .select("*")
          .eq("status", "open")
          .order("created_at", { ascending: false })
          .limit(Math.min(50, Math.max(1, filter?.limit ?? 30)));
        if (filter?.workMode) q = q.eq("work_mode", filter.workMode);
        return q;
      },
      get: (id: string) =>
        supabase
          .from("project_notices")
          .select("*")
          .eq("id", uuidSchema.parse(id))
          .maybeSingle(),
      async create(input: ProjectNoticeInput) {
        const parsed = projectNoticeSchema.parse(input);
        return supabase
          .from("project_notices")
          .insert({
            ...parsed,
            location_city: parsed.location_city ?? null,
            owner_id: await userId(),
          })
          .select()
          .single();
      },
      update: (
        id: string,
        patch: Partial<ProjectNoticeInput> & { status?: "open" | "closed" },
      ) =>
        supabase
          .from("project_notices")
          .update(patch)
          .eq("id", uuidSchema.parse(id))
          .select()
          .single(),
      toggleSpark: (noticeId: string) =>
        supabase.rpc("toggle_notice_spark", {
          p_notice_id: uuidSchema.parse(noticeId),
        }),
      comments: {
        list: (noticeId: string) =>
          supabase
            .from("notice_comments")
            .select("*")
            .eq("notice_id", uuidSchema.parse(noticeId))
            .order("created_at", { ascending: true }),
        async create(input: NoticeCommentInput) {
          const parsed = noticeCommentSchema.parse(input);
          return supabase
            .from("notice_comments")
            .insert({
              notice_id: parsed.notice_id,
              parent_id: parsed.parent_id ?? null,
              body: parsed.body,
              author_id: await userId(),
            })
            .select()
            .single();
        },
      },
      inquiries: {
        listForNotice: (noticeId: string) =>
          supabase
            .from("notice_inquiries")
            .select("*")
            .eq("notice_id", uuidSchema.parse(noticeId))
            .order("created_at", { ascending: false }),
        async mine(noticeId: string) {
          const me = await viewerId();
          if (!me) return { data: null, error: null };
          return supabase
            .from("notice_inquiries")
            .select("*")
            .eq("notice_id", uuidSchema.parse(noticeId))
            .eq("applicant_id", me)
            .maybeSingle();
        },
        submit: (input: NoticeInquiryInput) => {
          const parsed = noticeInquirySchema.parse(input);
          return supabase.rpc("submit_notice_inquiry", {
            p_notice_id: parsed.notice_id,
            p_role: parsed.role,
            p_work_mode: parsed.work_mode,
            p_attached_film_ids: parsed.attached_film_ids,
            p_note: parsed.note,
          });
        },
        review: (
          inquiryId: string,
          decision: "shortlisted" | "admitted" | "passed",
        ) =>
          supabase.rpc("review_notice_inquiry", {
            p_inquiry_id: uuidSchema.parse(inquiryId),
            p_decision: decision,
          }),
      },
      ensureRoom: (noticeId: string) =>
        supabase.rpc("ensure_notice_room", {
          p_notice_id: uuidSchema.parse(noticeId),
        }),
    },
    rooms: {
      listMine: () =>
        supabase
          .from("project_rooms")
          .select("*")
          .order("updated_at", { ascending: false }),
      get: (roomId: string) =>
        supabase
          .from("project_rooms")
          .select("*")
          .eq("id", uuidSchema.parse(roomId))
          .maybeSingle(),
      update: (
        roomId: string,
        patch: {
          phase?: "pre_prod" | "shoot" | "post" | "wrap";
          script_version?: string;
          script_text?: string;
          huddle_url?: string | null;
        },
      ) => {
        if (patch.phase) roomPhaseSchema.parse(patch.phase);
        return supabase
          .from("project_rooms")
          .update({ ...patch, updated_at: new Date().toISOString() })
          .eq("id", uuidSchema.parse(roomId))
          .select()
          .single();
      },
      members: (roomId: string) =>
        supabase
          .from("room_members")
          .select("*")
          .eq("room_id", uuidSchema.parse(roomId))
          .order("joined_at", { ascending: true }),
      messages: {
        list: (
          roomId: string,
          channel?: "general" | "camera-lighting" | "sound-score" | "post-edit",
        ) => {
          let q = supabase
            .from("room_messages")
            .select("*")
            .eq("room_id", uuidSchema.parse(roomId))
            .order("created_at", { ascending: true });
          if (channel) q = q.eq("channel", channel);
          return q;
        },
        async send(input: RoomMessageInput) {
          const parsed = roomMessageSchema.parse(input);
          return supabase
            .from("room_messages")
            .insert({
              ...parsed,
              sender_id: await userId(),
              is_system: false,
            })
            .select()
            .single();
        },
        edit(messageId: string, body: string) {
          const parsed = roomMessageEditSchema.parse({
            message_id: messageId,
            body,
          });
          return supabase.rpc("edit_room_message", {
            p_message_id: parsed.message_id,
            p_body: parsed.body,
          });
        },
        remove(messageId: string) {
          return supabase.rpc("delete_room_message", {
            p_message_id: uuidSchema.parse(messageId),
          });
        },
        reactions: {
          list: (messageIds: string[]) => {
            const ids = uuidSchema.array().max(500).parse(messageIds);
            if (!ids.length) {
              return Promise.resolve({ data: [], error: null });
            }
            return supabase
              .from("room_message_reactions")
              .select("*")
              .in("message_id", ids);
          },
          async add(messageId: string, emoji: string) {
            const parsed = messageReactionSchema.parse({
              message_id: messageId,
              emoji,
            });
            return supabase
              .from("room_message_reactions")
              .insert({
                message_id: parsed.message_id,
                user_id: await userId(),
                emoji: parsed.emoji,
              })
              .select()
              .single();
          },
          async remove(messageId: string, emoji: string) {
            const parsed = messageReactionSchema.parse({
              message_id: messageId,
              emoji,
            });
            return supabase
              .from("room_message_reactions")
              .delete()
              .eq("message_id", parsed.message_id)
              .eq("user_id", await userId())
              .eq("emoji", parsed.emoji);
          },
        },
      },
      tasks: {
        list: (roomId: string) =>
          supabase
            .from("room_tasks")
            .select("*")
            .eq("room_id", uuidSchema.parse(roomId))
            .order("created_at", { ascending: true }),
        async create(input: RoomTaskInput) {
          const parsed = roomTaskSchema.parse(input);
          return supabase
            .from("room_tasks")
            .insert({ ...parsed, created_by: await userId() })
            .select()
            .single();
        },
        updateStatus: (
          taskId: string,
          status: "todo" | "in_progress" | "locked",
        ) =>
          supabase
            .from("room_tasks")
            .update({ status, updated_at: new Date().toISOString() })
            .eq("id", uuidSchema.parse(taskId))
            .select()
            .single(),
        remove: (taskId: string) =>
          supabase
            .from("room_tasks")
            .delete()
            .eq("id", uuidSchema.parse(taskId)),
      },
      shots: {
        list: (roomId: string) =>
          supabase
            .from("room_storyboard_shots")
            .select("*")
            .eq("room_id", uuidSchema.parse(roomId))
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true }),
        create: (input: RoomStoryboardShotInput) =>
          supabase
            .from("room_storyboard_shots")
            .insert(roomStoryboardShotSchema.parse(input))
            .select()
            .single(),
        updateStatus: (
          shotId: string,
          status: "planned" | "shot" | "approved",
        ) =>
          supabase
            .from("room_storyboard_shots")
            .update({ status })
            .eq("id", uuidSchema.parse(shotId))
            .select()
            .single(),
        remove: (shotId: string) =>
          supabase
            .from("room_storyboard_shots")
            .delete()
            .eq("id", uuidSchema.parse(shotId)),
      },
      assets: {
        list: (roomId: string) =>
          supabase
            .from("room_assets")
            .select("*")
            .eq("room_id", uuidSchema.parse(roomId))
            .order("created_at", { ascending: false }),
        async create(input: RoomAssetInput) {
          const parsed = roomAssetSchema.parse(input);
          return supabase
            .from("room_assets")
            .insert({ ...parsed, uploaded_by: await userId() })
            .select()
            .single();
        },
      },
      timecodeNotes: {
        list: (roomId: string) =>
          supabase
            .from("room_timecode_notes")
            .select("*")
            .eq("room_id", uuidSchema.parse(roomId))
            .order("timecode_seconds", { ascending: true })
            .order("created_at", { ascending: true }),
        async create(input: RoomTimecodeNoteInput) {
          const parsed = roomTimecodeNoteSchema.parse(input);
          return supabase
            .from("room_timecode_notes")
            .insert({
              room_id: parsed.room_id,
              asset_id: parsed.asset_id ?? null,
              timecode_seconds: parsed.timecode_seconds,
              body: parsed.body,
              author_id: await userId(),
            })
            .select()
            .single();
        },
      },
      scriptNotes: {
        list: (roomId: string) =>
          supabase
            .from("room_script_notes")
            .select("*")
            .eq("room_id", uuidSchema.parse(roomId))
            .order("created_at", { ascending: true }),
        async create(input: RoomScriptNoteInput) {
          const parsed = roomScriptNoteSchema.parse(input);
          return supabase
            .from("room_script_notes")
            .insert({ ...parsed, author_id: await userId() })
            .select()
            .single();
        },
      },
    },
  };
}

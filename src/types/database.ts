export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type QuizQuestion = {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceQuote?: string;
  topicSlug?: string;
};

export type QuizData = QuizQuestion[];

export type Flashcard = {
  id: number;
  front: string;
  back: string;
  sourceQuote?: string;
};

export type FlashcardData = Flashcard[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          is_subscribed: boolean;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          free_credits_used: number;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          is_subscribed?: boolean;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          free_credits_used?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          is_subscribed?: boolean;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          free_credits_used?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          file_path: string;
          page_count: number;
          notes: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          file_path: string;
          page_count?: number;
          notes?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          file_path?: string;
          page_count?: number;
          notes?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exam_kits: {
        Row: {
          id: string;
          document_id: string;
          user_id: string;
          cheat_sheet: string;
          quiz_data: QuizData;
          flashcards: FlashcardData;
          share_token: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          document_id: string;
          user_id: string;
          cheat_sheet: string;
          quiz_data: QuizData;
          flashcards?: FlashcardData;
          share_token?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          document_id?: string;
          user_id?: string;
          cheat_sheet?: string;
          quiz_data?: QuizData;
          flashcards?: FlashcardData;
          share_token?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exam_kits_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_kits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicTables = Database["public"]["Tables"];

export type Tables<T extends keyof PublicTables> = PublicTables[T]["Row"];
export type TablesInsert<T extends keyof PublicTables> =
  PublicTables[T]["Insert"];
export type TablesUpdate<T extends keyof PublicTables> =
  PublicTables[T]["Update"];

export type Profile = Tables<"profiles">;
export type StudyDocument = Tables<"documents">;
export type ExamKit = Tables<"exam_kits">;

export interface Database {
  public: {
    Tables: {
      families: {
        Row: {
          id: string;
          name: string;
          invite_code: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          invite_code?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          invite_code?: string;
          created_at?: string;
        };
      };
      profiles: {
        Row: {
          id: string;
          family_id: string;
          display_name: string;
          tier: "managed" | "manager";
          is_admin: boolean;
          is_creator: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          family_id: string;
          display_name: string;
          tier: "managed" | "manager";
          is_admin?: boolean;
          is_creator?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          family_id?: string;
          display_name?: string;
          tier?: "managed" | "manager";
          is_admin?: boolean;
          is_creator?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      parent_children: {
        Row: {
          parent_id: string;
          child_id: string;
          assigned_at: string;
        };
        Insert: {
          parent_id: string;
          child_id: string;
          assigned_at?: string;
        };
        Update: never;
      };
      demotion_requests: {
        Row: {
          id: string;
          user_id: string;
          initiated_by: string;
          status: "pending" | "approved" | "cancelled";
          impact_summary: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          initiated_by: string;
          status?: "pending" | "approved" | "cancelled";
          impact_summary?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          initiated_by?: string;
          status?: "pending" | "approved" | "cancelled";
          impact_summary?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}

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
            "acesso_modulos": {
                  Row: {
                    "liberado": boolean,"modulo": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "liberado": boolean,"modulo": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "liberado"?: boolean,"modulo"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"categorias": {
                  Row: {
                    "created_at": string,"id": string,"nome": string,"ordem": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"nome": string,"ordem"?: number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nome"?: string,"ordem"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lancamentos": {
                  Row: {
                    "categoria_id": string | null,"created_at": string,"data": string,"descricao": string,"id": string,"pagamento": string,"resolvido": boolean,"tipo": string,"updated_at": string,"user_id": string,"valor": number,"valor_real": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "categoria_id"?: string | null,"created_at"?: string,"data": string,"descricao": string,"id"?: string,"pagamento": string,"resolvido"?: boolean,"tipo": string,"updated_at"?: string,"user_id"?: string,"valor": number,"valor_real"?: number | null
                  }
                  Update: {
                    "categoria_id"?: string | null,"created_at"?: string,"data"?: string,"descricao"?: string,"id"?: string,"pagamento"?: string,"resolvido"?: boolean,"tipo"?: string,"updated_at"?: string,"user_id"?: string,"valor"?: number,"valor_real"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lancamentos_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    }
                  ]
                },"planner_categorias": {
                  Row: {
                    "created_at": string,"id": string,"nome": string,"ordem": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"nome": string,"ordem"?: number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nome"?: string,"ordem"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"preferencias": {
                  Row: {
                    "dia_fechamento": number | null,"renda_mensal": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dia_fechamento"?: number | null,"renda_mensal"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "dia_fechamento"?: number | null,"renda_mensal"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tarefas": {
                  Row: {
                    "categoria_id": string | null,"concluida": boolean,"concluida_em": string | null,"created_at": string,"data": string | null,"descricao": string,"fotos": (string)[],"id": string,"prioridade": string,"titulo": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "categoria_id"?: string | null,"concluida"?: boolean,"concluida_em"?: string | null,"created_at"?: string,"data"?: string | null,"descricao"?: string,"fotos"?: (string)[],"id"?: string,"prioridade"?: string,"titulo": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "categoria_id"?: string | null,"concluida"?: boolean,"concluida_em"?: string | null,"created_at"?: string,"data"?: string | null,"descricao"?: string,"fotos"?: (string)[],"id"?: string,"prioridade"?: string,"titulo"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tarefas_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "planner_categorias"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_definir_modulo":
{ Args: { "alvo": string,"m": string,"valor": boolean }; Returns: undefined
                           },
"admin_listar_usuarios":
{ Args: Record<PropertyKey, never>; Returns: {
              "admin": boolean,"email": string,"financeiro": boolean,"planner": boolean,"user_id": string
            }[]
                           },
"meus_modulos":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"modulo_padrao":
{ Args: { "m": string }; Returns: boolean
                           },
"sou_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"tem_modulo":
{ Args: { "m": string }; Returns: boolean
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const

"use client";
import { createClient } from "@/lib/supabase-browser";
// "use server"
import { createContext, useContext, useEffect, useState } from "react";
// import { supabaseClient } from "@/lib/supabase-client";

const AuthContext = createContext();

export const AuthContextProvider = ({ children }) => {
    const [session, setSession] = useState(undefined);
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    const supabase = createClient();

    useEffect(() => {
        const loadSession = async () => {
            setIsLoading(true);
            try {
                const {
                    data: { session },
                    error
                } = await supabase.auth.getSession();

                if (error) {
                    console.error("Auth session error:", error);
                    setSession(null);
                    setUser(null);
                } else {
                    setSession(session);
                    setUser(session?.user ?? null);
                }
            } catch (error) {
                console.error("Auth context error:", error);
                setSession(null);
                setUser(null);
            } finally {
                setIsLoading(false);
            }
        };

        loadSession();

        const { data: listener } = supabase.auth.onAuthStateChange(
            async (event, session) => {
                // Don't set loading for auth state changes after initial load to prevent flickering
                if (["SIGNED_IN", "TOKEN_REFRESHED"].includes(event)) {
                    setSession(session);
                    setUser(session?.user ?? null);
                }
                if (event === "SIGNED_OUT") {
                    setSession(null);
                    setUser(null);
                }
            },
        );

        return () => listener.subscription.unsubscribe();
    }, []);

    //   // Sign out
    //   async function signOut() {
    //     const { error } = await supabase.auth.signOut();
    //     if (error) {
    //       console.error("Error signing out:", error);
    //     }
    //   }

    return (
        <AuthContext.Provider
            value={{
                user,
                session,
                isLoading, // Expose loading state
                // signUpNewUser,
                // signInUser,
                // signOut,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const UserAuth = () => {
    return useContext(AuthContext);
};

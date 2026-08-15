import { useState, useEffect } from "react"
import { collection, addDoc, serverTimestamp, query, where, onSnapshot, orderBy, limit } from "firebase/firestore"
import { FIREBASE_FUNCTION_API_BASE_URL } from "@/compos/constants"
import axios from "axios"
import { uploadWithRetry } from "@/compos/utils/cloudflare"
import { generateUniqueId } from "@/compos/utils/f"
import { db } from "../../firebase"

export interface Message {
    id: string,
    text?: string
    file?: string | File | null,
    message_error?: string,
    download_error?: string,
    loading?: boolean,
    admin_key?: string
    client_id: string
    sender_is_admin?: boolean,
    created_at?: any
}

export const userIsAdmin = (adminKey?: string) => (adminKey || "").length > 0

const useChat = (clientId: string, adminKey?: string) => {
    const [ loadingMessages, setLoadingMessages ] = useState<boolean>(true)
    const [ hasLoadingError, setHasLoadingError ] = useState<boolean>(false)

    const [messages, setMessages] = useState<Message[]>([])
    const [message, setMessage] = useState<Message>({
        id: "",
        text: "",
        admin_key: adminKey,
        client_id: clientId,
        sender_is_admin: userIsAdmin(adminKey)
    })
    

    useEffect(() => {
        if (!clientId) return

        const messagesRef = collection(db, "messages")

        const q = query(
            messagesRef,
            where("client_id", "==", clientId),
            orderBy("created_at", "desc"),
            limit(20)
        )

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetchedMessages: Message[] = []

            snapshot.forEach(doc => {
                const data = doc.data() as Message
                fetchedMessages.push(data)
            })

            setMessages(fetchedMessages.reverse())
            setHasLoadingError(false)
            setLoadingMessages(false)
            console.log("useChat.messages:", fetchedMessages)
        }, (error) => {
            setHasLoadingError(true)
            console.log("useChat.loadMessages.error:", error)
            setLoadingMessages(false)
        })

        return () => unsubscribe()

    }, [clientId])

    const sendMessage = (msg?: Message) => {
        return new Promise(async (resolve, reject) => {
            const messageText = msg? msg.text : message.text
            const messageFile = msg? msg.file : message.file as File
            
            if (!messageText && !messageFile) {
                return reject(new Error("Message contents empty"))
            }

            const messageId = generateUniqueId(16)

            setMessages(prev => [...prev, { 
                ...(msg || message), id: messageId, loading: true,
                client_id: clientId,
                admin_key: adminKey,
                sender_is_admin: userIsAdmin(adminKey)
            }])

            setMessage({
                id: generateUniqueId(16),
                text: "",
                client_id: clientId,
                admin_key: adminKey,
                sender_is_admin: userIsAdmin(adminKey)
            })

            const data: Message = {
                id: messageId,
                text: messageText,
                client_id: clientId,
                admin_key: adminKey
            }

            if (messageFile && typeof messageFile !== "string") {
                var fileExtArray = messageFile.name.split(".")
                var fileExt = fileExtArray[fileExtArray.length - 1]

                const uploadResult = await uploadWithRetry(clientId, [{
                    id: "11",
                    file: messageFile,
                    fileName: `${messageId}.${fileExt}`,
                    dir: `users`,
                }], [], false)

                if (uploadResult[0].error) {
                    setMessages(prev => prev.map(m => 
                        m.id === messageId 
                        ? { ...m, loading: false, message_error: uploadResult[0].error }
                        : m
                    ))
                    return reject(new Error(uploadResult[0].error))
                } else {
                    data.file = uploadResult[0].url
                }
            }

            axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/send_message`, data)
                .then((result) => {
                    setMessages(prev => prev.map(m => 
                        m.id === messageId 
                        ? { ...m, loading: false, message_error: undefined, file: data.file }
                        : m
                    ))
                    resolve(result.data)
                })
                .catch((error: any) => {
                    setMessages(prev => prev.map(m => 
                        m.id === messageId 
                        ? { ...m, loading: false, message_error: error?.response?.data?.error || error?.message }
                        : m
                    ))
                    reject(error?.response?.data || { error: error?.message })
                })
        })
    }

    const updateMessage = async (text?: string | null, file?: File | null) => {
        console.log("useChats.updateMessage.args", text, file, message)
        setMessage({
            ...message,
            text: (text === undefined || text === null) ? message.text : text,
            file: file === undefined ? message.file : file,
            admin_key: adminKey,
            client_id: clientId,
            sender_is_admin: userIsAdmin(adminKey),
            loading: true
        })
    }
    
    const retryMessage = (messageId: string) => {
        const failedMessage = messages.find(m => m.id === messageId)
        if (!failedMessage) return

        setMessages(prev => prev.filter(m => m.id !== messageId)) // Remove old errored message

        sendMessage({
            id: generateUniqueId(16),
            text: failedMessage.text,
            file: failedMessage.file,
            admin_key: adminKey,
            client_id: clientId,
        })
    }

    const deleteMessage = (messageId: string) => {
        const targetMessage = messages.find(m => m.id === messageId)
        if (!targetMessage) return

        const isSavedOnServer = !targetMessage.message_error && !targetMessage.loading

        setMessages(prev => prev.filter(m => m.id !== messageId))
        if (isSavedOnServer) {
            axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/delete_message`, { 
                id: messageId, 
                admin_key: adminKey, 
                client_id: clientId 
            })
            .then(() => {
                // setMessages(prev => prev.filter(m => m.id !== messageId))
            })
            .catch((error) => {
                console.error("Error deleting message from server:", error)
            })
        }
    }

    function replaceHost(url: string, newHost: string) {
        try {
            const parsed = new URL(url);
            parsed.host = newHost;
            return parsed.toString();
        } catch (err) {
            console.error("Invalid URL:", url);
            return null;
        }
    }

    const downloadFile = async (messageId: string) => {
        const message = messages.find(m => m.id === messageId)
        if (!message || !message.file) return
        const fileUrl = (replaceHost(message.file as string, "r2.linkclone.com") || message.file) as string
        try {
            window.open(fileUrl, "_blank") // Open the file URL in a new tab
            /*
            setMessages(prev => prev.map(m => 
                m.id === messageId 
                ? { ...m, loading: true, download_error: undefined }
                : m
            ))
            // Fetch the file content from the URL
            const response = await fetch(fileUrl);

            if (!response.ok) {
                throw new Error("Failed to fetch the file");
            }

            // Get the file as a Blob
            const fileBlob = await response.blob();

            // Extract file name from the URL or specify your own filename
            const filename = fileUrl.split("/").pop(); // or use a default name

            // Create a download link for the Blob
            const link = document.createElement('a');
            link.href = URL.createObjectURL(fileBlob);
            link.download = filename || "download"; // Default filename if not available in URL

            // Programmatically trigger a click on the download link
            link.click();

            // Clean up the object URL after the download is initiated
            URL.revokeObjectURL(link.href);
            
            setMessages(prev => prev.map(m => 
                m.id === messageId 
                ? { ...m, loading: false, download_error: undefined }
                : m
            ))*/
        } catch (error: any) {
            setMessages(prev => prev.map(m => 
                m.id === messageId 
                ? { ...m, loading: false, download_error: error?.msg || "Failed to download file" }
                : m
            ))
            
            console.error("Error downloading file:", error);
        }
    };      

    return {
        messages,
        message,
        sendMessage,
        updateMessage,
        retryMessage,
        deleteMessage,
        downloadFile,
        loadingMessages,
        hasLoadingError
    }
}

export default useChat
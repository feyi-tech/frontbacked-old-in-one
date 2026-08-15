import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  VStack,
  Text,
  HStack,
  Heading,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Image,
  Progress,
  IconButton,
  Icon
} from '@chakra-ui/react';
import FaFromImage from '../widgets/FaFromImage';
import CuteButton from '../widgets/CuteButton';
import { FaBars, FaChevronLeft, FaDownload, FaEllipsisV, FaFileDownload, FaPaperclip, FaPaperPlane, FaTelegramPlane, FaTimes, FaTrash, FaUndo } from "react-icons/fa"
import useChat, { Message, userIsAdmin } from './hooks/useChat';
import { resizeImage } from '@/compos/utils/imageHelper';
import { isImage, scrollToEnd } from './utils';
import UrlPreview from './UrlPreview';
import Loading from '../widgets/Loading';
import useColorValue from '@/compos/hooks/useColorValue';
import useLang from './hooks/useLang';

interface ChatProps {
  clientId: string,
  adminKey?: string,
  colorAccent?: any,
  borderRadius?: any,
  colorSender?: any, colorRecipient?: any,
  lang?: string
}

interface ChatStateBox {
  children: any
}
export const ChatStateBox: React.FC<ChatStateBox> = ({ children }) => {
  return (
    <HStack w="100%" mt="2rem" justifyContent="center" alignItems="center">
      {children}
    </HStack>
  )
}

export default function Chat({ 
  colorAccent = "#4299e1", 
  colorSender = "#3182ce", 
  colorRecipient = "#3e2e8f0",
  borderRadius = 8,
  clientId, adminKey, lang
}: ChatProps
) {

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const isMobile = false//useBreakpointValue<boolean>({ base: true, md: false });
  const [messageStarted, setMessageStarted] = useState<boolean>()
  
  console.log("Chat:", clientId, adminKey)
  const { 
    messages,
    message,
    sendMessage,
    updateMessage,
    retryMessage,
    deleteMessage, 
    downloadFile,
    loadingMessages,
    hasLoadingError
  } = useChat(clientId, adminKey)

  const editableRef = React.useRef<HTMLDivElement | null>(null);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const [ messageMenuOpened, setMessageMenuOpened ] = useState<string>()

  const { t } = useLang(lang)

  // Keep DOM in sync with state (especially for clearing)
  useEffect(() => {
    if (message.text !== undefined && editableRef.current && editableRef.current.innerText !== message.text) {
      editableRef.current.innerText = message.text;
    }
  }, [message.text]);

  // Scroll to bottom when messages change
  useEffect(() => {
    const el = document.getElementById("messagesEnd")
    if(el) {
      console.log("ScrollElement: ", el)
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, messageStarted]);

  const isUser = (msg: Message, adminKey?: string) => {
    const positive = (userIsAdmin(adminKey) && msg.sender_is_admin) || (!userIsAdmin(adminKey) && !msg.sender_is_admin)
    //if(msg.text === "test") console.log("isUserTest3:", msg, positive, adminKey, userIsAdmin(adminKey), msg.sender_is_admin)
    return positive
  }  

  const renderMessages = useMemo(() => (
      <VStack w="100%" spacing={2} p={4} overflowY="auto" flex="1" align="stretch" justify="flex-end" 
      overflowX="hidden">
        {messages.map((msg, idx) => (
          <Box
            key={idx}
            maxW="75%"
            p={3}
            borderRadius="2xl"
            boxShadow="md"
            fontSize="sm"
            alignSelf={isUser(msg, adminKey) ? 'flex-end' : 'flex-start'}
            bg={isUser(msg, adminKey) ? colorSender : colorRecipient}
            color={isUser(msg, adminKey) ? 'white' : 'black'} 
            cursor="pointer"
            onClick={() => {
              messageMenuOpened == msg.id? setMessageMenuOpened(undefined) : setMessageMenuOpened(msg.id)
            }}
          >
            <Box>
              {msg.file? <UrlPreview src={msg.file} maxH="100px" showLoading={msg.loading} opacity={msg.loading? 0.5 : 1} /> : null}
              {
                msg.loading?
                <Progress size="md" isIndeterminate /> : null
              }
              {
                msg.message_error || msg.download_error?
                <Text as="div" color={useColorValue("errorColor.light", "errorColor.dark")}>{t(msg.message_error? "failed_to_send_msg" : "failed_to_download")/*msg.message_error*/}</Text>
                : null
              }
            </Box>
            <Text as="div" className='notranslate'>{msg.text}</Text>
            <HStack justifyContent="flex-end" mt={2}>
              {
                msg.message_error && !msg.loading?
                <>
                  <IconButton icon={<FaUndo color="white" />} 
                  title={t("resend_message")} aria-label={t("resend_message")} background="orange.500" _hover={{
                    background: "orange.500", opacity: 0.7
                  }}
                  mr={2} cursor="pointer" onClick={() => {
                    retryMessage(msg.id)
                  }} />
                </> : null
              }
              {
                !msg.message_error && !msg.loading && msg.file && typeof msg.file === "string" && messageMenuOpened == msg.id?
                <IconButton icon={<FaFileDownload color="white" />} cursor="pointer" 
                title={t("download_file")} aria-label={t("download_file")} background="green.500" _hover={{
                  background: "green.500", opacity: 0.7
                }}
                onClick={() => {
                  downloadFile(msg.id as string)
                }} /> : null
              }
              {
                !msg.loading && !msg.message_error && messageMenuOpened == msg.id?
                <IconButton icon={<FaTrash color="white" />} 
                title={t("delete")} aria-label={t("delete")} background="red.500" _hover={{
                  background: "red.500", opacity: 0.7
                }}
                mr={2} cursor="pointer" onClick={() => {
                  deleteMessage(msg.id)
                }} />
                : null
              }
            </HStack>
          </Box>
        ))}
        
        <div id="messagesEnd" ref={messagesEndRef} /> {/* Empty div to anchor scrolling */}
      </VStack>
  ), [adminKey, messages, messageMenuOpened]);

  const chatStarter = (
    <Box w="100%">
      <Box w="100%" minH="100px" bg={colorAccent} color="white" p="1rem" mb={4}>
        <HStack justifyContent="flex-start" alignItems="flex-end" mb={4}>
          <Heading fontWeight="bold" fontSize="1.8rem">{t("hello_chat_user")}</Heading>
          <FaFromImage alt="👋" title=":wave:" size={"32px"} src="/assets/images/hand-wave.png" />
        </HStack>
        
        <Text>
          { !userIsAdmin(adminKey)? t("hello_chat_user_desc_customer") : t("hello_chat_user_desc_admin") }
        </Text>
        <div className="g-translate-box red-theme" data-lang=""></div>
      </Box>
      <HStack w="100%" justifyContent="center">
        <CuteButton rightIcon={<FaTelegramPlane />} bg={colorAccent} onClick={() => {
          setMessageStarted(true)
        }}>
          { !userIsAdmin(adminKey)? t("send_message_label_customer") : t("send_message_label_admin") }
        </CuteButton>
      </HStack>
    </Box>
  )

  const [ processing, setProcessing ] = useState<boolean>()

  const handleClickUpload = () => {
    const maxFileSize = 1024 * 500;
    // Create and configure the file input
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*,application/pdf,text/plain";
    fileInput.style.display = 'none';
    document.body.appendChild(fileInput);

    fileInput.addEventListener("change", async (event) => {
      const files = (event.target as HTMLInputElement).files;
      document.body.removeChild(fileInput);

      if (files && files.length > 0) {
        const file = files[0];

        const reader = new FileReader();

        reader.onload = async (event) => {
          const result = event.target?.result as string;

          if (!result) {
            console.log("handleClickUpload.error.2", `FileReader result is empty or undefined`);
            return;
          }

          if (maxFileSize && maxFileSize > 0 && isImage(file) && file.size > maxFileSize) {
            console.log("handleClickUpload.error.3", `File size exceeds maxFileSize, resizing...`);

            setProcessing(true);
            const resizedImage = await resizeImage(file, maxFileSize);

            console.log("handleClickUpload", `Image resized.size: ${resizedImage.base64.length}`);
            
            updateMessage(null, resizedImage.file);
            setProcessing(false);
          } else {
            updateMessage(null, file);
            setProcessing(false);
          }
        };

        reader.onerror = (error: any) => {
          console.log("handleClickUpload.error", `FileReader.onerror fired: ${error?.message || error}`);
        };

        reader.readAsDataURL(file);
      } else {
        console.log("handleClickUpload.error", `No file selected or file input is empty`);
      }
    });

    
    fileInput.click();
  };

  const submitMessage = () => {
    sendMessage().then().catch(e => {
      console.log("submitMessage:", e.message)
    })
  }

  const chatBox = (
    <Box pos="relative"
    bg="#f7f7f9"
    w="100vw"
    h={'100vh'}
    >
      {
        messageStarted?
        <Box w="100%" h="100%">
          <HStack w="100%" h="50px" bg={colorAccent} justifyContent="space-between" alignItems="center" px="0.5rem">
            <HStack>
              <Box cursor="pointer" onClick={() => {
                setMessageStarted(false)
              }}>
                <FaChevronLeft color="white" />
              </Box>
              <Image src="/support-profile.svg" width="40px" height="40px" mx="0.5rem" 
                borderRadius="50%" border="0.5px solid #dfdfdf" 
              />
              <VStack>
                <Text fontSize="1.2rem" color="white !important">{ userIsAdmin(adminKey)? t("admin_chat_title") : t("customer_chat_title") }</Text>
              </VStack>
            </HStack>
          </HStack>
          <VStack w="100%" h="calc(100% - 50px)" justifyContent="space-between" alignItems="flex-start" pos="relative">
            <VStack id="messagesContainer" w="100%" h="calc(100% - 50px)" justifyContent="flex-start" 
            alignItems="flex-start" 
            overflowY="auto" overflowX="hidden">
              {
                hasLoadingError?
                <ChatStateBox>
                  <Text overflowX="hidden" color={useColorValue("errorColor.light", "errorColor.dark")}>
                    {t("failed_to_load_messages")}
                  </Text>
                </ChatStateBox>
                :
                !loadingMessages?
                <Box w="100%" overflowX="hidden">
                  {renderMessages}
                </Box>
                :
                <ChatStateBox>
                  <Box>
                    <Loading type={Loading.TYPES.threeDots} color="blue" />
                    <Text color="#bfbfbf" fontSize="1.2rem" fontStyle="italic">{t("please_wait")}</Text>
                  </Box>
                </ChatStateBox>
              }
            </VStack>
            
            <HStack
              borderTopWidth={1}
              w="100%"
              bg="white"
              color="#333"
              justifyContent="flex-start"
              alignItems="flex-end"
              boxShadow="transparent 0px 0px 0px"
              borderTop="1px solid #f7f7f9"
              spacing="0"
              _focusWithin={{
                boxShadow: "rgba(0, 0, 0, 0.1) 0px -2px 8px"
              }}
            >
              <Box
                position="relative"
                flex="1"
                minH="50px"
                px="8px"
                py="6px" maxH="150px"
                overflowY="hidden"
                overflowX="hidden"
                border="none !important"
                contentEditable={!loadingMessages}
                _focusVisible={{
                  outline: "none !important"
                }}
                _before={{
                  content: `"${loadingMessages? t("please_wait") : t("text_input_placeholder")}"`,
                  position: 'absolute',
                  left: '8px',
                  width: '100%',
                  top: '6px',
                  color: '#8f8f8f',
                  pointerEvents: 'none',
                  display: 'block',
                }}
                _focus={{
                  _before: { content: '""', border: "none !important" },
                  border: "none !important"
                }}
                sx={{
                  '&:not(:empty)::before': {
                    content: '""',
                  },
                }}
                ref={editableRef}
                onInput={(e: React.FormEvent<HTMLDivElement>) => {
                  const text = (e.target as HTMLDivElement).innerText.replace(/\n/g, ' ');
                  updateMessage(text);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault(); // Prevent line break
                    submitMessage()
                  }
                }}
              ></Box>
              {
                message?.file?
                <HStack width="50px" height="50px" pos="relative" 
                  onClick={() => {
                    updateMessage(undefined, null)
                  }}>
                  <UrlPreview src={message.file} maxH="50px" maxW="50px" />
                  <Box pos="absolute" top="12.5px" left="12.5px" cursor="pointer">
                    <FaTimes color="rgb(204, 31, 54)" size="30px" />
                  </Box>
                </HStack>
                : null
              }
              <Box mr="2px" cursor="pointer" p="8px" onClick={handleClickUpload}>
                <FaPaperclip size="18px" color={colorAccent} />
              </Box>
              <Box mr="2px" cursor="pointer" p="8px" onClick={submitMessage}>
                <FaPaperPlane size="24px" color={colorAccent} />
              </Box>
            </HStack>

          </VStack>
        </Box>
        :
        chatStarter
      }
    </Box>
  );

  return (
    <Box bg="transparent" className="fb-chat"
    position="fixed"
    display="flex"
    flexDir="column" justifyContent="flex-end"
    zIndex={50}
    transition="all 0.3s"
    w={'100vw'}
    h={'100vh'} overflow="hidden">

      { chatBox }
      <style jsx global>
        {
          `fb-chat * {oveflow-x: hidden !important;}`
        }
      </style>
    </Box>
  );
}
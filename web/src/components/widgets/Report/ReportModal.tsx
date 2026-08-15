import { FaCopy, FaTelegramPlane } from "react-icons/fa"
import CuteButton from "../CuteButton"
import ModalPop from "../ModalPop"
import { VStack, Text, HStack, Link } from "@chakra-ui/react"
import CopyView from "../CopyView"

interface ReportModal {
    title?: string,
    isOpen?: boolean,
    onClose: () => void
}

const ReportModal: React.FC<ReportModal> = ({ title, isOpen, onClose }) => {

    const dmLink = "https://t.me/feyi_tech";
    const channelLink = "https://t.me/frontbacked";

    return (
        <>
            {
                !isOpen ? null :
                <ModalPop title={title || `Report a Deposit Issue`} isOpen={true} onClose={onClose}>
                    <VStack spacing={4}>
                        <Text fontSize="sm" textAlign="center">
                            To report, either <b>open</b> our Telegram DM link directly or <b>copy</b> it:
                        </Text>

                        <HStack spacing={3}>
                            <CuteButton 
                                status="info" 
                                leftIcon={<FaTelegramPlane />} 
                                onClick={() => window.open(dmLink, "_blank")}
                            >
                                Open in Telegram
                            </CuteButton>
                            <CopyView as={CuteButton}
                                status="warning" 
                                leftIcon={<FaCopy />} 
                                textToCopy={dmLink}
                                onCopyMessage={"Telegram direct messaging link copied."}
                                hideCopyIcon
                            >
                                Copy Link
                            </CopyView>
                        </HStack>

                        <Text fontSize="xs" color="gray.500" textAlign="center">
                            Also, check out our Telegram channel 👉{" "}
                            <Link href={channelLink} isExternal color="blue.400" fontWeight="semibold">
                                @frontbacked
                            </Link>
                        </Text>
                    </VStack>
                </ModalPop>
            }
        </>
    )
}

export default ReportModal
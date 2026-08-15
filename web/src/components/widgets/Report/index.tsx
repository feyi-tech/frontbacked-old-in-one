import { FaEdit } from "react-icons/fa"
import CuteButton from "../CuteButton"
import { useDisclosure } from "@chakra-ui/react"
import ReportModal from "./ReportModal"

interface ReportButton {
    children?: any,
    title?: string,
    hideButton?: boolean,
    isOpenExternal?: boolean,
    onCloseExternal?: () => void
}

const ReportButton: React.FC<ReportButton> = ({ children, title, hideButton, isOpenExternal, onCloseExternal }) => {
    const { isOpen, onOpen, onClose } = useDisclosure();

    return (
        <>
            {
                hideButton? null : 
                <CuteButton id="repport" 
                    status="error" 
                    rightIcon={<FaEdit />} 
                    fontSize="11px" 
                    padding="0.2rem" 
                    minW="0px" 
                    minH="0px" 
                    onClick={onOpen}
                >
                    { children || "Report Now"}
                </CuteButton>
            }
            <ReportModal title={title} isOpen={isOpen} onClose={onClose} />
        </>
    )
}

export default ReportButton
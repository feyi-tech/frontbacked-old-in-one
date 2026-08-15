import { Text } from "@chakra-ui/react"
import { FaMoneyBill } from "react-icons/fa"
import usePaystackPendingDeposits from "../widgets/PaystackDeposit/usePaystackPendingDeposits"
import { amountFormatDefault } from "../../utils/f";


interface PendingDepositsConfirmation {
}
const PendingDepositsConfirmation: React.FC<PendingDepositsConfirmation> = () => {

    const { 
        unconfirmedDepositsCount,
        balancePendingInUsd,
    } = usePaystackPendingDeposits();
    
    return (
        <>
            {
                balancePendingInUsd > 0?
                <Text color="green.500" mt="0.5rem" as="div" fontSize="12px" alignSelf="flex-start" fontStyle="italic" fontWeight="bold">
                    <FaMoneyBill style={{display: "inline"}} />&nbsp;You have {unconfirmedDepositsCount} recent {unconfirmedDepositsCount > 1? "deposits" : "deposit"} of around &#8358;{amountFormatDefault(balancePendingInUsd)} currently being confirmed. and will be credited to your balance once confirmed. Please be patient.
                </Text>
                : null
            }
        </>
    )
}

export default PendingDepositsConfirmation
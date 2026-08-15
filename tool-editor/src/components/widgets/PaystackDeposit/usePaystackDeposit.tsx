import { createContext, useContext, useEffect, useState } from "react";
import PaystackDeposit from ".";
import usePaystackBalance from "./usePaystackBalance";
import usePaystackPendingDeposits from "./usePaystackPendingDeposits";
import Swal from "sweetalert2";

const PageLoadContext = createContext({})

interface PaystackDepositProvider {
    children: any
}

interface PaystackResult {
    balanceInUsd: number,
    unconfirmedDepositsCount: number,
    balancePendingInUsd: number,
    paystackOpened: boolean,
    onPaystackOpen: (defaultAmount?: string) => Promise<void>,
    onPaystackClose: () => void
}

let onSuccess: (value: void) => void;
let onError: (error?: Error) => void;

export const PaystackDepositProvider: React.FC<PaystackDepositProvider> = ({ children }) => {
    const [ paystackOpened, setOpen ] = useState<boolean>();
    const [ defaultAmount, setDefaultAmount ] = useState<string>();
    
    const { balanceInUsd, balanceUpdating } = usePaystackBalance();
    const { unconfirmedDepositsCount, balancePendingInUsd } = usePaystackPendingDeposits();

    const onPaystackOpen = (defaultAmount?: string) => {
        return new Promise((resolve, reject) => {/*
            Swal.fire({
                icon: "info",
                title: "Wallet under maintainance.",
                text: "Please the wallet system is currently under maintainance. Kindly bear with us."
            })*/
            onSuccess = resolve
            onError = reject
            
            setDefaultAmount(defaultAmount)
            setOpen(true);
            //reject(new Error("Please the wallet system is currently under maintainance. Kindly bear with us."))
        })
    }

    const onPaystackClose = () => {
        setOpen(false)
    }

    const result = {
        balanceInUsd,
        unconfirmedDepositsCount,
        balancePendingInUsd,
        paystackOpened,
        onPaystackOpen,
        onPaystackClose
    }

    return (
        <PageLoadContext.Provider value={result}>
            {children}
            { paystackOpened? <PaystackDeposit onClose={onPaystackClose} defaultAmount={defaultAmount} onSuccess={onSuccess} onError={onError} /> : null }
        </PageLoadContext.Provider>
    )
}

export default function usePaystackDeposit(): PaystackResult {
    return useContext(PageLoadContext) as PaystackResult
}
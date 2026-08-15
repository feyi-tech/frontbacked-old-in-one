import React, { useState } from 'react';
import Script from 'next/script';
import { FIREBASE_FUNCTION_API_BASE_URL, PAYSTACK_PK } from '@/root/src/app-config';
import { useFrontbacked } from 'use-frontbacked';
import Swal from 'sweetalert2';
import {
  Box,
  Heading,
  Input,
  Button,
  VStack,
  useToast,
  Text,
} from '@chakra-ui/react';
import ModalPop from '../ModalPop';
import { User } from 'firebase/auth';
import axios from 'axios';
import { collection, doc } from 'firebase/firestore';
import InputBox from '../InputBox';
import Quote from '../Quote';
import { amountFormatDefault } from '@/root/src/utils/f';
import usePaystackBalance from './usePaystackBalance';

declare global {
  interface Window {
    PaystackPop: any;
  }
}

interface PaystackDepositProps {
  defaultAmount?: string;
  onClose: () => void;
  onSuccess?: () => void;
  onError?: (error?: Error) => void;
}

interface WemaDetails {
  amount: number,
  expiry: Date,
  bankName: string,
  bankAccountNumber: string,
  bankAccountName: string
}

const PaystackDeposit: React.FC<PaystackDepositProps> = ({ defaultAmount, onClose, onSuccess, onError }) => {
  const [amount, setAmount] = useState<string>(defaultAmount || '');
  const [currency, setCurrency] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const { user, signIn, db } = useFrontbacked();
  const {balanceInUsd } = usePaystackBalance();
  const toast = useToast();

  const [wemaDetails, setWemaDetails] = useState<WemaDetails>()

  const logPaystackTx = (user: User, payment_reference: string) => {
    return new Promise((resolve, reject) => {
        user.getIdToken().then((authToken) => {
            axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/log_paystack_deposit`, {
                payment_reference
            },
            {
              headers: {
                Authorization: authToken,
              },
            })
            .then((result) => {
                resolve(result.data)
            })
            .catch((error: any) => {
                reject(error?.response?.data || {error: error?.message})
            })
        });
    })
  }

  const getWemaDetails = (user: User, payment_reference: string): Promise<WemaDetails> => {
    return new Promise((resolve, reject) => {
        user.getIdToken().then((authToken) => {
            axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/get_wema_details`, {
                payment_reference
            },
            {
              headers: {
                Authorization: authToken,
              },
            })
            .then((result) => {
                resolve(result.data)
            })
            .catch((error: any) => {
                reject(error?.response?.data || {error: error?.message})
            })
        });
    })
  }

  const handlePay = async () => {
    if(loading) return
    if (!amount || isNaN(Number(amount))) {
      Swal.fire('Error', 'Please enter a valid numeric amount.', 'error');
      return;
    }

    if(!db) {
        Swal.fire({
            icon: 'error',
            text: 'Initialization not complete. Please try again in a few seconds.',
        })
        return;
    }

    if (!user) {
      Swal.fire({
        icon: 'error',
        text: 'Please sign in or sign up first',
      }).then(() => {
        signIn(
          'Please sign in first to make a deposit.',
          'Please sign up first to make a deposit.'
        )
          .then(() => {
            handlePay(); // Retry payment after sign-in
          })
          .catch((e) => {
            Swal.fire({
              icon: 'error',
              text: e?.message || 'Sign in failed',
            });
          });
      });
      return;
    }

    setLoading(true)

    const paystackAmount = parseInt(amount, 10)// * 100;

    const reference = doc(collection(db, "paystack_transactions")).id.toUpperCase()

    let token;

    try {
      token = await user.getIdToken();

      const wDetails = await getWemaDetails(user, reference)
      setWemaDetails(wDetails)

    } catch(e) {
      Swal.fire({
        icon: 'error',
        text: 'Failed to get your authentication infos.',
      })
      setLoading(false)
      return;
    }
  };

  const handlePayNotWema = async () => {
    if(loading) return
    if (!amount || isNaN(Number(amount))) {
      Swal.fire('Error', 'Please enter a valid numeric amount.', 'error');
      return;
    }

    if(!db) {
        Swal.fire({
            icon: 'error',
            text: 'Initialization not complete. Please try again in a few seconds.',
        })
        return;
    }

    if (!user) {
      Swal.fire({
        icon: 'error',
        text: 'Please sign in or sign up first',
      }).then(() => {
        signIn(
          'Please sign in first to make a deposit.',
          'Please sign up first to make a deposit.'
        )
          .then(() => {
            handlePay(); // Retry payment after sign-in
          })
          .catch((e) => {
            Swal.fire({
              icon: 'error',
              text: e?.message || 'Sign in failed',
            });
          });
      });
      return;
    }

    setLoading(true)

    const paystackAmount = parseInt(amount, 10) * 100;

    const reference = doc(collection(db, "paystack_transactions")).id.toUpperCase()

    let token;

    try {
      token = await user.getIdToken();

    } catch(e) {
      Swal.fire({
        icon: 'error',
        text: 'Failed to get your authentication infos.',
      })
      setLoading(false)
      return;
    }

    const redr = `https://goalcards.store/pay-flow?amount=${paystackAmount}&email=${user.email}&ref=${reference}&token=${token}`
    window.location.href = redr

    /*
    const handler = window.PaystackPop.setup({
      key: PAYSTACK_PK,
      email: user.email,
      amount: paystackAmount,
      currency: 'NGN',
      ref: reference,
      metadata: {
        custom_fields: [
          {
            display_name: 'Deposit',
            variable_name: 'deposit_amount',
            value: amount,
          },
        ],
      },
      callback: (response: any) => {
        console.log("Paystack.Done", response)
        logPaystackTx(user, reference)
        .then(res => {
            console.log("Paystack.Done.logged.ok", res)
        })
        .catch(e => {
            console.log("Paystack.Done.logged.ok", e)
        })

        Swal.fire({
            icon: "success",
            title: "Deposit Successfully made.",
            text: "Your deposit was successfully received and is now being processed."
        })
        // TODO: send response.reference to your server
        onClose(); // Close modal/component
        if(onSuccess) onSuccess()
      },
      onClose: () => {
        toast({
          title: 'Transaction Cancelled',
          description: 'You closed the Paystack popup.',
          status: 'info',
          duration: 4000,
          isClosable: true,
        });
        onClose();
        if(onError) onError()
      },
    });

    handler.openIframe();*/
  };

  /*return (<Box pos="absolute" top="0" left="0" right="0" bottom="0" bg="#f00">

  </Box>)*/
  
  return (
    <>
    {/*
      <Script
        src="https://js.paystack.co/v1/inline.js"
        strategy="afterInteractive"
      />*/}
      {
        !wemaDetails?
        <ModalPop title={`Make a Deposit`} subtitle={user?.email || "jj"} isOpen={true} onClose={onClose}>
          <VStack spacing={4}>
              <Quote status="info">
                  Enter the amount to deposit in naira. Don't worry, you will be able to pay in Cedis, USD, GPB, or EUR if you can't pay in naira.
              </Quote>
              <InputBox
                  type={InputBox.TYPES.number}
                  title="Enter Amount(Naira)"
                  placeholder={`Enter Amount in Naira`}
                  value={amount}
                  numberDecimals={0}
                  onChange={(e) => setAmount(e)}
                  helperText={
                      <Text as="div" p="0px !important" m="0px !important" fontWeight="bold">Current Balance: <Text as="div" color="green.500" p="0px !important" m="0px !important" display="inline">&#8358;{amountFormatDefault(balanceInUsd)}</Text></Text>
                  }
              />
              <Button
              isLoading={loading}
              colorScheme="green"
              width="full"
              fontStyle={loading? "italic" : "normal"}
              cursor={loading? "not-allowed" : "pointer"}
              opacity={loading? 0.7 : 1}
              onClick={handlePay}
              >
                { loading? "Please wait..." : "Deposit Now" }
              </Button>
              <Button variant="ghost" width="full" onClick={onClose}>
                Cancel
              </Button>
          </VStack>
        </ModalPop>
        :
        <ModalPop title={`Payement Details`} isOpen={true} onClose={() => {
          Swal.fire({
            icon: "warning",
            title: "Close Payment",
            text: "Are you sure you want to close the payment window?",
            showConfirmButton: true,
            showCancelButton: true,
            confirmButtonText: "Yes",
            cancelButtonText: "No, Don't Close it."
          })
          .then((r) => {
            if(r.isConfirmed && onClose) onClose()
          })
        }}>
          <VStack spacing={4}>
              <Quote status="info">
                  Please transfer exactly { wemaDetails.amount } naira to the below account details.
              </Quote>
              <InputBox
                  type={InputBox.TYPES.number}
                  title="Enter Amount(Naira)"
                  placeholder={`Enter Amount in Naira`}
                  value={amount}
                  numberDecimals={0}
                  onChange={(e) => setAmount(e)}
                  helperText={
                      <Text as="div" p="0px !important" m="0px !important" fontWeight="bold">Current Balance: <Text as="div" color="green.500" p="0px !important" m="0px !important" display="inline">&#8358;{amountFormatDefault(balanceInUsd)}</Text></Text>
                  }
              />
              <Button
              isLoading={loading}
              colorScheme="green"
              width="full"
              fontStyle={loading? "italic" : "normal"}
              cursor={loading? "not-allowed" : "pointer"}
              opacity={loading? 0.7 : 1}
              onClick={handlePay}
              >
                { loading? "Please wait..." : "Deposit Now" }
              </Button>
              <Button variant="ghost" width="full" onClick={onClose}>
                Cancel
              </Button>
          </VStack>
        </ModalPop>
      }


    </>
  );
};

export default PaystackDeposit;
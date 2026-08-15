'use client';

import React, { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import {
  Box,
  Button,
  HStack,
  Icon,
  Spacer,
  Tag,
  Text,
  VStack,
} from '@chakra-ui/react';
import { FaRegClock, FaCheckCircle } from 'react-icons/fa';
import { User } from 'firebase/auth';
import { collection, doc } from 'firebase/firestore';
import { useFrontbacked } from 'use-frontbacked';

import { amountFormatNoDecimals, pretifyNumber } from '@/root/src/utils/f';
import ModalPop from '../ModalPop';
import InputBox from '../InputBox';
import Quote from '../Quote';
import usePaystackBalance from './usePaystackBalance';
import useWemaPaymentDetector from './useWemaPaymentDetector';
import { FIREBASE_FUNCTION_API_BASE_URL } from '@/root/src/app-config';
import axios from 'axios';
import { timestampToDate } from '@/root/src/utils/time';
import LoadingBalls from '../../anims/LoadingBalls';

interface PaystackDepositProps {
  defaultAmount?: string;
  onClose: () => void;
  onSuccess?: () => void;
  onError?: (error?: Error) => void;
}

interface WemaDetails {
  success: boolean;
  message?: string;
  amount: number;
  payment_reference: string;
  expiry: Date;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
}

const PAYMENT_DISABLED = false;
const PaystackDeposit: React.FC<PaystackDepositProps> = ({
  defaultAmount,
  onClose,
  onSuccess,
}) => {
  const [amount, setAmount] = useState<string>(defaultAmount || '');
  const [loading, setLoading] = useState<boolean>(false);
  const { user, signIn, db } = useFrontbacked();
  const { balanceInUsd } = usePaystackBalance();

  const [wemaDetails, setWemaDetails] = useState<WemaDetails>();
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [timeLeft, setTimeLeft] = useState<number>(0);

  const [checkPayment, setCheckPayment] = useState<boolean>();

  const { paymentConfirmed } = useWemaPaymentDetector(paymentRef);

  // Countdown timer logic
  useEffect(() => {
    if (wemaDetails?.expiry) {
      const expiryTime = new Date(wemaDetails.expiry).getTime();
      const interval = setInterval(() => {
        const secondsLeft = Math.max(
          0,
          Math.floor((expiryTime - Date.now()) / 1000)
        );
        setTimeLeft(secondsLeft);
        if (secondsLeft <= 0) clearInterval(interval);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [wemaDetails?.expiry]);
  
  const getWemaDetails = (user: User, payment_reference: string, original_amount: number): Promise<WemaDetails> => {
    return new Promise((resolve, reject) => {
        user.getIdToken().then((authToken) => {
            axios.post(`${FIREBASE_FUNCTION_API_BASE_URL}/get_alat_details`, {
                payment_reference, original_amount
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

  function sanitizeAmount(input: any) {
    if (typeof input !== 'string') input = String(input);

    // Remove all characters except digits and the first decimal point
    const cleaned = input
      .replace(/[^\d.]/g, '')     // remove all except digits and .
      .replace(/(\..*?)\..*/g, '$1'); // keep only first decimal if multiple

    // Parse the number and remove decimals
    const amount = parseFloat(cleaned);

    // Return whole number without decimals
    return isNaN(amount) ? 0 : Math.floor(amount);
  }


  const handlePay = async () => {
    if(PAYMENT_DISABLED) {
      Swal.fire('Payment Disabled', 'Payment is temporarily disabled for maintenance. Please try again later.', 'info');
      return
    }
    
    if (loading) return;
    if (!amount) {
      Swal.fire('Error', 'Please enter the amount to deposit.', 'error');
      return;
    }

    var amt = sanitizeAmount(amount)

    if (!amt) {
      Swal.fire('Error', 'Please enter a valid numeric amount.', 'error');
      return;
    }
    
    if (amt < 1000) {
      Swal.fire('Error', 'The minimum deposit is 1000 naira.', 'error');
      return;
    }

    if (!db) {
      Swal.fire({
        icon: 'error',
        text: 'Initialization not complete. Please try again.',
      });
      return;
    }

    if (!user) {
      Swal.fire({ icon: 'error', text: 'Please sign in or sign up first' }).then(() => {
        signIn('Please sign in first.', 'Please sign up first.')
          .then(() => handlePay())
          .catch((e) =>
            Swal.fire({ icon: 'error', text: e?.message || 'Sign in failed' })
          );
      });
      return;
    }

    setLoading(true);
    const originalAmount = amt;
    const reference = doc(collection(db, 'paystack_transactions')).id.toUpperCase();

    //setPaymentRef(reference);

    try {
      const wDetails = await getWemaDetails(user, reference, originalAmount);
      if(!wDetails.success) {
        Swal.fire({
          icon: "info",
          title: "Try Again Later",
          text: wDetails.message || "Please try again later"
        })
        setLoading(false);
        return;
      }
      setPaymentRef(wDetails.payment_reference)

      const expiryTime = new Date(wDetails.expiry).getTime();
      const secondsLeft = Math.max(
          0,
          Math.floor((expiryTime - Date.now()) / 1000)
      );
      setTimeLeft(secondsLeft);

      setWemaDetails({
        ...wDetails,
        expiry: timestampToDate(wDetails.expiry)
      });
    } catch (e) {
      Swal.fire({ icon: 'error', text: 'Failed to get your payment details.' });
    } finally {
      setLoading(false);
    }
  };

  const formatTimeLeft = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleCloseRequest = () => {
    Swal.fire({
      icon: 'warning',
      title: 'Close Payment?',
      text: 'Are you sure you want to close the payment window?',
      showCancelButton: true,
      confirmButtonText: 'Yes, Close It',
      cancelButtonText: 'No, Keep It Open',
    }).then((r) => {
      if (r.isConfirmed) onClose();
    });
  };

  return (
    <>
      {!wemaDetails ? (
        <ModalPop title="Make a Deposit" subtitle={user?.email || 'User'} isOpen={true} onClose={onClose}>
          <VStack spacing={4}>
            <Quote status="info">
              Enter the amount to deposit in Naira. Don't worry, you can still pay in Cedis, USD, GBP, or EUR.
            </Quote>
            <InputBox
              type={InputBox.TYPES.text}
              title="Enter Amount (₦)"
              placeholder="50000"
              value={amount}
              numberDecimals={0}
              onChange={(e) => setAmount(e)}
              helperText={
                <>
                  <Text fontWeight="bold">
                    Current Balance: <Text as="span" color="green.500">&#8358;{amountFormatNoDecimals(balanceInUsd)}</Text>
                  </Text>
                  {
                    PAYMENT_DISABLED?
                    <Text fontWeight="bold" fontSize="13px">
                      <Text as="span" color="red.500">Payment is temporarily disabled for maintenance. Please try again later.</Text>
                    </Text> : null
                  }
                </>
              }
            />
            <Button
              isLoading={loading}
              colorScheme="green"
              width="full"
              onClick={handlePay}
            >
              {loading ? 'Please wait...' : 'Pay Now'}
            </Button>
            <Button variant="ghost" width="full" onClick={onClose}>
              Cancel
            </Button>
          </VStack>
        </ModalPop>
      ) : paymentConfirmed ? (
        <ModalPop title="✅ Payment Successful" isOpen={true} onClose={onClose}>
          <VStack spacing={6} align="center" textAlign="center">
            <Icon as={FaCheckCircle} color="green.400" boxSize={16} />
            <Text fontSize="lg" fontWeight="semibold">
              We've received your payment of <Text as="span" color="blue.600">&#8358;{amountFormatNoDecimals(wemaDetails.amount)}</Text>
            </Text>
            <Text fontSize="sm" color="gray.600">
              Your balance will be updated shortly.
            </Text>
            <Button colorScheme="green" onClick={() => {
              onSuccess?.();
              onClose();
            }}>
              Done
            </Button>
          </VStack>
        </ModalPop>
      ): checkPayment ? (
        <ModalPop title="🔎 Checking payment" isOpen={true} onClose={onClose}>
          <VStack spacing={6} align="center" textAlign="center">
            <LoadingBalls />
            <Box h="5px" />
            <Text fontSize="sm" color="gray.600" fontStyle="italic">
              Checking payment... Please be patient...
            </Text>
          </VStack>
        </ModalPop>
      ) : (
        <ModalPop title="Payment Details" isOpen={true} onClose={handleCloseRequest}>
          <VStack spacing={5} textAlign="center">
            {timeLeft !== 0 && (
              <>
                <Quote status="warning">
                  Please send <strong>exactly</strong>{' '}
                  <Text as="span" color="blue.600" fontWeight="bold">
                    &#8358;{amountFormatNoDecimals(wemaDetails.amount)}
                  </Text>
                  .
                  <Text color="red.500" fontWeight="semibold">
                    Do NOT send more or less.
                  </Text>
                  Sending a different amount will lead to permanent <strong>loss of funds</strong>.
                </Quote>

                <Box p={4} borderWidth="1px" borderRadius="md" width="100%" bg="gray.50">
                  <VStack spacing={2}>
                    <HStack width="100%">
                      <Text fontWeight="medium">Bank:</Text>
                      <Spacer />
                      <Text fontWeight="bold">{wemaDetails.bankName}</Text>
                    </HStack>
                    <HStack width="100%">
                      <Text fontWeight="medium">Account Number:</Text>
                      <Spacer />
                      <Text fontWeight="bold">{pretifyNumber(`${wemaDetails.bankAccountNumber}`, 3, " ")}</Text>
                    </HStack>
                    <HStack width="100%">
                      <Text fontWeight="medium">Account Name:</Text>
                      <Spacer />
                      <Text fontWeight="bold">{wemaDetails.bankAccountName}</Text>
                    </HStack>
                    <HStack width="100%">
                      <Text fontWeight="medium">Amount to Transfer:</Text>
                      <Spacer />
                      <Text fontWeight="bold" color="blue.600">
                        &#8358;{amountFormatNoDecimals(wemaDetails.amount)}
                      </Text>
                    </HStack>
                  </VStack>
                </Box>
              </>
            )}

            <Tag
              size="lg"
              colorScheme={timeLeft > 120 ? 'green' : timeLeft > 30 ? 'yellow' : 'red'}
              borderRadius="full"
            >
              <Icon as={FaRegClock} mr={2} />
              Time Left: {formatTimeLeft(timeLeft)}
            </Tag>

            {timeLeft === 0 ? (
              <Text color="red.500" fontWeight="bold">
                ❌ This payment session has expired. Please close it and generate a new one.
              </Text>
            ) : (
              <Text fontSize="sm" color="red.600" fontWeight="medium">
                Please complete payment <strong>before the timer expires</strong>. <br />
                Once expired, your payment will not be accepted.
              </Text>
            )}

            <Button onClick={() => {
              setCheckPayment(true)
            }} width="full" colorScheme="green">
              I've Paid. Check Payment
            </Button>

            <Button onClick={handleCloseRequest} width="full" colorScheme="gray">
              Close
            </Button>
          </VStack>
        </ModalPop>
      )}
    </>
  );
};

export default PaystackDeposit;
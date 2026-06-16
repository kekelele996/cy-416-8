import { Button, Form, Input, Modal, Rate, Space, Table, Tabs, Tag, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { BookingTimeline } from '@/components/common/BookingTimeline';
import { EmptyState } from '@/components/common/EmptyState';
import { BOOKING_MUTABLE_STATUSES, BookingStatus } from '@/constants/booking';
import { FORM_MESSAGES, REVIEW_MESSAGES } from '@/constants/messages';
import type { Booking } from '@/models/booking';
import { useAuth } from '@/hooks/useAuth';
import { useBookingStore } from '@/stores/bookingStore';
import { useRoomStore } from '@/stores/roomStore';
import { formatBookingStatus, formatTimeRange, getBookingStatusColor } from '@/utils/formatters';
import { normalizeAttendees } from '@/utils/validators';

interface ReviewFormValues {
  rating: number;
  review?: string;
}

export function MyBookings() {
  const rooms = useRoomStore((state) => state.rooms);
  const bookings = useBookingStore((state) => state.bookings);
  const cancel = useBookingStore((state) => state.cancel);
  const checkIn = useBookingStore((state) => state.checkIn);
  const edit = useBookingStore((state) => state.edit);
  const rate = useBookingStore((state) => state.rate);
  const { currentUser } = useAuth();
  const [editing, setEditing] = useState<Booking | undefined>();
  const [reviewing, setReviewing] = useState<Booking | undefined>();
  const [form] = Form.useForm<{ title: string; attendees: string }>();
  const [reviewForm] = Form.useForm<ReviewFormValues>();
  const roomMap = useMemo(() => new Map(rooms.map((room) => [room.id, room])), [rooms]);

  const owned = bookings.filter((booking) => booking.user_id === currentUser?.id);
  const joined = bookings.filter((booking) => booking.attendees.includes(currentUser?.name ?? ''));
  const timelineBookings = useMemo(
    () => Array.from(new Map([...owned, ...joined].map((booking) => [booking.id, booking])).values()).slice(0, 8),
    [joined, owned],
  );

  const openEdit = (booking: Booking) => {
    setEditing(booking);
    form.setFieldsValue({
      title: booking.title,
      attendees: booking.attendees.join('\n'),
    });
  };

  const openReview = (booking: Booking) => {
    setReviewing(booking);
    reviewForm.resetFields();
  };

  const columns = [
    {
      title: '会议',
      dataIndex: 'title',
      key: 'title',
      render: (title: string, record: Booking) => (
        <div>
          <Typography.Text strong>{title}</Typography.Text>
          <div className="text-xs text-[var(--rf-muted)]">{roomMap.get(record.room_id)?.name ?? '未知会议室'}</div>
          {record.rating !== undefined && (
            <div className="mt-1 text-xs text-[var(--rf-muted)]">
              <Rate disabled value={record.rating} className="!font-size-12 !margin-0" />
              {record.review && <span className="ml-2">{record.review}</span>}
            </div>
          )}
        </div>
      ),
    },
    {
      title: '时间',
      key: 'time',
      render: (_: unknown, record: Booking) => formatTimeRange(record.start_time, record.end_time),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: Booking['status']) => <Tag color={getBookingStatusColor(status)}>{formatBookingStatus(status)}</Tag>,
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Booking) => (
        <Space wrap>
          <Button size="small" disabled={!BOOKING_MUTABLE_STATUSES.includes(record.status)} onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Button size="small" onClick={() => checkIn(record.id)} disabled={record.checked_in}>
            签到
          </Button>
          <Button
            size="small"
            type={record.rating === undefined ? 'default' : 'default'}
            onClick={() => openReview(record)}
            disabled={record.status !== BookingStatus.ENDED}
          >
            {record.rating !== undefined ? '查看评价' : '评价'}
          </Button>
          <Button danger size="small" disabled={!BOOKING_MUTABLE_STATUSES.includes(record.status)} onClick={() => cancel(record.id)}>
            取消
          </Button>
        </Space>
      ),
    },
  ];

  const tableFor = (items: Booking[]) =>
    items.length ? (
      <Table rowKey="id" columns={columns} dataSource={items} pagination={{ pageSize: 6 }} />
    ) : (
      <EmptyState title="暂无会议" description="创建或加入会议后会显示在这里" />
    );

  return (
    <div className="page-shell">
      <div className="page-heading">
        <div>
          <Typography.Title level={2} className="!m-0">
            我的会议
          </Typography.Title>
          <Typography.Paragraph className="!m-0 text-[var(--rf-muted)]">
            查看、编辑、取消和签到会议
          </Typography.Paragraph>
        </div>
      </div>

      <div className="booking-layout">
        <section className="surface-panel">
          <Tabs
            items={[
              { key: 'owned', label: '我创建的', children: tableFor(owned) },
              { key: 'joined', label: '我参与的', children: tableFor(joined) },
            ]}
          />
        </section>
        <section className="surface-panel">
          <BookingTimeline title="近期会议时间轴" bookings={timelineBookings} rooms={rooms} />
        </section>
      </div>

      <Modal
        title="编辑会议"
        open={Boolean(editing)}
        onCancel={() => setEditing(undefined)}
        onOk={() => form.submit()}
        okText="保存"
        cancelText="取消"
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values) => {
            if (!editing) {
              return;
            }
            await edit(editing.id, {
              title: values.title,
              attendees: normalizeAttendees(values.attendees),
            });
            setEditing(undefined);
          }}
        >
          <Form.Item name="title" label="会议主题" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="attendees" label="参会人" rules={[{ required: true }]}>
            <Input.TextArea rows={4} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={reviewing?.rating !== undefined ? '会议评价' : '评价会议室体验'}
        open={Boolean(reviewing)}
        onCancel={() => setReviewing(undefined)}
        onOk={() => {
          if (reviewing?.rating !== undefined) {
            setReviewing(undefined);
          } else {
            reviewForm.submit();
          }
        }}
        okText={reviewing?.rating !== undefined ? '关闭' : '提交评价'}
        cancelText="取消"
        okButtonProps={{ disabled: reviewing?.rating !== undefined ? false : false }}
      >
        {reviewing?.rating !== undefined ? (
          <Space direction="vertical" size={16} className="w-full">
            <div>
              <Typography.Text type="secondary">评分</Typography.Text>
              <div>
                <Rate disabled value={reviewing.rating} />
              </div>
            </div>
            <div>
              <Typography.Text type="secondary">评价内容</Typography.Text>
              <Typography.Paragraph className="!mt-1 !mb-0">
                {reviewing.review || '暂无文字评价'}
              </Typography.Paragraph>
            </div>
            {reviewing.reviewed_at && (
              <Typography.Text type="secondary" className="text-xs">
                评价时间：{reviewing.reviewed_at}
              </Typography.Text>
            )}
          </Space>
        ) : (
          <Form
            form={reviewForm}
            layout="vertical"
            onFinish={async (values) => {
              if (!reviewing) {
                return;
              }
              const ok = await rate(reviewing.id, values.rating, values.review?.trim());
              if (ok) {
                setReviewing(undefined);
              }
            }}
          >
            <Form.Item
              name="rating"
              label={REVIEW_MESSAGES.ratingPlaceholder}
              rules={[{ required: true, message: FORM_MESSAGES.ratingRequired }]}
            >
              <Rate />
            </Form.Item>
            <Form.Item
              name="review"
              label="文字评价（选填）"
              rules={[{ min: 5, message: FORM_MESSAGES.reviewTooShort }]}
            >
              <Input.TextArea rows={4} placeholder={REVIEW_MESSAGES.reviewPlaceholder} />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </div>
  );
}
